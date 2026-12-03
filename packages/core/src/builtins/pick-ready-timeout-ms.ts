import type { TargetDefinition } from '../types.ts';
import { getTargetReadyTimeoutMs } from './get-target-ready-timeout-ms.ts';

// A timer longer than this fires at once, as `setTimeout` keeps its delay in 32 bits.
export const maxReadyTimeoutMs = 2_147_483_647;

export interface ReadyTimeoutFacts {
  readonly target: TargetDefinition;

  // The caller's `--timeout-ms`, when it passed one.
  readonly sessionTimeoutMs: number | undefined;
}

// A caller who passes `--timeout-ms` sets the whole deadline, so the wait lasts as long. The
// command's deadline still ends the wait first, as it started earlier.
export function pickReadyTimeoutMs(facts: ReadyTimeoutFacts): number {
  return Math.min(
    facts.sessionTimeoutMs ?? getTargetReadyTimeoutMs(facts.target),
    maxReadyTimeoutMs,
  );
}
