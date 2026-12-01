import type { Envelope } from '../envelope/envelope.ts';
import type { RunEvent } from '../state/run-event.ts';

export const journeyRunCommand = 'journey.run';

// The envelopes of `journey run` in a run's log since the doctor last ran, in order.
export function collectJourneyRuns(events: readonly RunEvent[]): readonly Envelope[] {
  let runs: Envelope[] = [];

  for (const event of events) {
    if (event.type === 'doctor-passed' || event.type === 'doctor-failed') {
      runs = [];
    } else if (event.type === 'envelope' && event.envelope.command === journeyRunCommand) {
      runs.push(event.envelope);
    }
  }

  return runs;
}
