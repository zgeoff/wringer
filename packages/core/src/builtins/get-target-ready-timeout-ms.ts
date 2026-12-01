import type { TargetDefinition } from '../types.ts';

const defaultReadyTimeoutMs = 120_000;

// An attach target has no ready line of its own, so it always waits the default.
export function getTargetReadyTimeoutMs(target: TargetDefinition): number {
  return target.mode === 'launch'
    ? (target.readyTimeoutMs ?? defaultReadyTimeoutMs)
    : defaultReadyTimeoutMs;
}
