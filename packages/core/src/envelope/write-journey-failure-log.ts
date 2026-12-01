import { pickContextTarget } from '../dispatch/pick-context-target.ts';
import { journeyTargetVariable, pickJourneyTag } from '../dispatch/pick-journey-tag.ts';
import { findOwnValue } from '../find-own-value.ts';
import type { StatePort } from '../state/create-file-state.ts';
import type { Wringer } from '../types.ts';
import type { Envelope } from './envelope.ts';

export interface JourneyFailureLog {
  readonly state: StatePort;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly now: Date;
}

// Logs the envelope of a journey script's call that failed before dispatch, such as on a flag the
// CLI could not parse, to the run of the journey's target, so `journey run` reads it as the call
// that stopped the script. A call outside a journey, or one whose target has no run, logs nothing.
export async function writeJourneyFailureLog(
  wringer: Wringer,
  envelope: Envelope,
  request: JourneyFailureLog,
): Promise<void> {
  const journey = pickJourneyTag(request.env);

  if (journey === null) {
    return;
  }

  const pointers = await request.state.readPointers();

  const target = pickContextTarget({
    targetNames: [...wringer.targets.keys()],
    sessionTarget: undefined,
    journeyTarget: request.env[journeyTargetVariable],
    savedTarget: pointers.target,
    commandKey: envelope.command,
  });

  const runID = findOwnValue(pointers.currentRun, target);

  if (runID === undefined) {
    return;
  }

  await request.state.appendEvent(runID, {
    type: 'envelope',
    at: request.now.toISOString(),
    drive: false,
    envelope,
    journey,
  });
}
