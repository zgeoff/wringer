import type { RegisteredCommand } from '../types.ts';

const drivingBuiltins = new Set(['guide', 'lint', 'features']);

// A command that drives is one a verdict counts: a driver command, a repo command, `guide`, `lint`
// or `features`.
export function isDrivingCommand(command: RegisteredCommand): boolean {
  return command.kind !== 'builtin' || drivingBuiltins.has(command.info.path.join(' '));
}
