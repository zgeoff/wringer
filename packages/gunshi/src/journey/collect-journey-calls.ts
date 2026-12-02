import type { Envelope, RunEvent } from '@wringer/core';

export interface JourneyCall {
  // The feature file line the call ran on, or null when the script gave none.
  readonly line: number | null;
  readonly envelope: Envelope;
}

// The CLI calls a journey made, in the order their envelopes reached the run's log.
export function collectJourneyCalls(
  events: readonly RunEvent[],
  journeyID: string,
): readonly JourneyCall[] {
  return events.flatMap((event) =>
    event.type === 'envelope' && event.journey?.id === journeyID
      ? [{ line: event.journey.line, envelope: event.envelope }]
      : [],
  );
}
