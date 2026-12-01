import type { RegisteredCommand, TargetDefinition } from '../types.ts';

export const defaultTimeoutMs = 120_000;

// The caller's `--timeout-ms` wins, then the deadline the command picks for its target, such as
// `up` for the target's ready wait, then the command's own.
export function pickCommandTimeoutMs(
  command: RegisteredCommand,
  target: TargetDefinition,
  sessionTimeoutMs: number | undefined,
): number {
  const targetTimeoutMs = command.kind === 'builtin' ? command.pickTimeoutMs?.(target) : undefined;

  return sessionTimeoutMs ?? targetTimeoutMs ?? command.info.timeoutMs ?? defaultTimeoutMs;
}
