import type { RegisteredCommand } from '../types.ts';

const drivingBuiltins = new Set(['guide', 'lint', 'features']);

// A command that drives is one a verdict counts: a driver command, a repo command, a built-in that
// needs a run and its doctor, such as `exec`, and `guide`, `lint` or `features`.
export function isDrivingCommand(command: RegisteredCommand): boolean {
  if (command.kind !== 'builtin') {
    return true;
  }

  return (
    (command.info.needsRun === true && command.info.needsDoctor === true) ||
    drivingBuiltins.has(command.info.path.join(' '))
  );
}
