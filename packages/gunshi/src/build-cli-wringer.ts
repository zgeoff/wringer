import { WringerError } from '@wringer/core';
import type { RegisteredCommand, Wringer } from '@wringer/core';
import { buildGuideCommand } from './guide-command/build-guide-command.ts';
import { buildLintCommand } from './lint-command/build-lint-command.ts';

// The registry with the `lint` and `guide` built-ins added. Both read what this package ships, so
// this package adds them, not core.
export function buildCLIWringer(wringer: Wringer, skillFolder: string): Wringer {
  const added = [buildLintCommand(skillFolder), buildGuideCommand()];

  for (const command of added) {
    const key = command.info.path.join(' ');

    if (wringer.commands.has(key)) {
      throw new WringerError('usage', { message: `Two commands share the name \`${key}\`.` });
    }
  }

  return Object.freeze({
    ...wringer,
    skillFolder,
    commands: new Map([...wringer.commands, ...added.map((command) => toEntry(command))]),
  });
}

function toEntry(command: RegisteredCommand): [string, RegisteredCommand] {
  return [command.info.path.join(' '), command];
}
