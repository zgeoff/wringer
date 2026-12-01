import type { TargetDefinition } from '../types.ts';
import { getTargetReadyTimeoutMs } from './get-target-ready-timeout-ms.ts';

export interface ReadyTimeoutFacts {
  readonly target: TargetDefinition;

  // The caller's `--timeout-ms`, when it passed one.
  readonly sessionTimeoutMs: number | undefined;

  // The time left before the command's deadline.
  readonly leftMs: number;
}

// A caller who passes `--timeout-ms` sets the whole deadline, so the wait runs until it. A wait
// shorter than the deadline would fail a slow start the caller gave time to.
export function pickReadyTimeoutMs(facts: ReadyTimeoutFacts): number {
  if (facts.sessionTimeoutMs !== undefined) {
    return Math.max(1, facts.leftMs);
  }

  return getTargetReadyTimeoutMs(facts.target);
}
