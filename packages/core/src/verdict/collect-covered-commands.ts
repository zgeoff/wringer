import type { Envelope } from '../envelope/envelope.ts';
import type { LoggedEvent } from '../state/parse-run-log.ts';

export interface CoveredSpan {
  readonly feature: string;
  readonly from: number;
  readonly to: number;
}

// The commands a verdict covers: each envelope of a command that drives, in the span of the run's
// log, whose feature is the verdict's or that ran while no feature was current. A failed command is
// among them. `done`, `report` and the upload all read the commands through here.
export function collectCoveredCommands(
  entries: readonly LoggedEvent[],
  span: CoveredSpan,
): readonly Envelope[] {
  return entries.flatMap((entry) =>
    entry.line >= span.from &&
    entry.line <= span.to &&
    entry.event.type === 'envelope' &&
    entry.event.drive &&
    (entry.event.envelope.feature === span.feature || entry.event.envelope.feature === null)
      ? [entry.event.envelope]
      : [],
  );
}
