import { WringerError } from '../wringer-error.ts';
import { pickJourneyOutcome } from './pick-journey-outcome.ts';

// Why `done` refuses a feature whose last `journey run` on the run failed, or null when the feature
// has no journey run on the run, or its last one passed. `results` holds the data of journey runs
// since the doctor last ran, in order.
export function findJourneyRefusal(
  results: readonly unknown[],
  feature: string,
  runID: string,
): WringerError | null {
  const last = results
    .flatMap((result) => {
      const outcome = pickJourneyOutcome(result, feature);

      return outcome === null ? [] : [outcome];
    })
    .at(-1);

  if (last?.status !== 'failed') {
    return null;
  }

  const why =
    last.stop === null
      ? 'it stopped'
      : `it stopped at line ${last.stop.line} of the feature file, ${last.stop.reason === 'timeout' ? 'when its time ran out' : 'on a failed command'}: \`${last.stop.shell}\``;

  return new WringerError('check-failed', {
    message: `The last \`journey run\` of ${feature} on run ${runID} failed: ${why}.`,
    hint: `Fix the app or the journey, run \`up --restart\` and \`doctor\`, then run \`journey run ${feature}\` again. Or report ${feature} as not verified.`,
  });
}
