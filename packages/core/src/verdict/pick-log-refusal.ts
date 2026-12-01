import { z } from 'zod';
import type { Envelope } from '../envelope/envelope.ts';
import type { RunView } from '../state/build-run-view.ts';
import type { RunViewRefusal } from '../state/create-file-state.ts';
import { WringerError } from '../wringer-error.ts';
import { findJourneyRefusal } from './find-journey-refusal.ts';
import { findVerdictRefusal } from './find-verdict-refusal.ts';
import { pickJourneyOutcome } from './pick-journey-outcome.ts';
import { doneCommand } from './read-verdicts.ts';

const doneArgsSchema = z.looseObject({ feature: z.string().optional() });

// Only a verdict that `done` gave needs the run, as it stands under the lock, to still match the
// run `done` read: the same doctor, and no failed `journey run` of the feature since. The feature
// comes from the call, as `done` picks it, since a verdict over the data cap is no longer inline.
export function pickLogRefusal(
  envelope: Envelope,
  read: RunView | undefined,
  rawArgs: unknown,
): RunViewRefusal | null {
  if (envelope.command !== doneCommand || !envelope.ok) {
    return null;
  }

  const args = doneArgsSchema.safeParse(rawArgs);
  const feature = (args.success ? args.data.feature : undefined) ?? envelope.feature;

  return (current) =>
    findVerdictRefusal(read, current) ??
    (feature === null ? null : findLateJourneyRefusal(read, current, feature));
}

// `done` read the journey runs it saw before it took the lock, so only a later one can change the
// answer. A later run whose result went to a payload file can't be read under the lock.
function findLateJourneyRefusal(
  read: RunView | undefined,
  current: RunView | undefined,
  feature: string,
): WringerError | null {
  const late = current?.journeyRunsAfterDoctor.slice(read?.journeyRunsAfterDoctor.length ?? 0);
  const runID = current?.runID ?? 'none';

  for (const run of (late ?? []).toReversed()) {
    if (run.truncatedPath !== undefined) {
      return new WringerError('check-failed', {
        message: `A \`journey run\` on run ${runID} ended while \`done\` judged ${feature}.`,
        hint: `Run \`done\` again.`,
      });
    }

    if (pickJourneyOutcome(run.data, feature) !== null) {
      return findJourneyRefusal([run.data], feature, runID);
    }
  }

  return null;
}
