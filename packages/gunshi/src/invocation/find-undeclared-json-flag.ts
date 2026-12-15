import type { CommandFlags } from '../gunshi-commands/build-command-flags.ts';
import { pickLeadingCommandPath } from './pick-leading-command-path.ts';

const jsonFlag = /^--(?:no-)?json(?:=[\s\S]*)?$/u;

// Every command prints JSON unless asked for text, so wringer has no `--json` flag, and gunshi would
// print its own JSON help for `--help --json`. A command that declares its own flag of the name
// takes it. The first such flag as typed, before its `=`, that the command does not own, or null.
export function findUndeclaredJSONFlag(
  argv: readonly string[],
  flags: CommandFlags,
): string | null {
  const terminator = argv.indexOf('--');
  const words = terminator === -1 ? argv : argv.slice(0, terminator);
  const commandWords = words.filter((word) => !word.startsWith('-'));
  const command = flags.get(pickLeadingCommandPath(commandWords, flags.keys()).join(' '));

  const owned = new Set(
    (command?.fields ?? []).flatMap((field) => {
      if (field.positional) {
        return [];
      }

      return field.type === 'boolean' ? [field.flag, `no-${field.flag}`] : [field.flag];
    }),
  );

  for (const word of words) {
    const typed = word.split('=')[0] ?? word;

    if (jsonFlag.test(word) && !owned.has(typed.slice(2))) {
      return typed;
    }
  }

  return null;
}
