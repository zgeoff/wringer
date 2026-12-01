import type { Evidence } from '../envelope/envelope.ts';
import type { RunEvent } from '../state/run-event.ts';

// The evidence of the last envelope in the run's log that kept any, or none.
export function collectLastEvidence(events: readonly RunEvent[]): Evidence[] {
  const last = events.findLast(
    (event) => event.type === 'envelope' && event.envelope.evidence.length > 0,
  );

  return last?.type === 'envelope' ? [...last.envelope.evidence] : [];
}
