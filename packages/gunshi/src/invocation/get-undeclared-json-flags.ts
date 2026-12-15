import { kebabnize } from 'gunshi/utils';
import type { CommandFlags } from '../gunshi-commands/build-command-flags.ts';
import { globalArgs } from '../gunshi-commands/constants.ts';
import { pickLeadingCommandPath } from './pick-leading-command-path.ts';

const jsonFlag = /^--(?:no-)?json(?:=[\s\S]*)?$/u;

// Every command prints JSON unless asked for text, so wringer has no `--json` flag, and gunshi would
// print its own JSON help for `--help --json`. A command that declares its own flag of the name
// takes it. Each such flag as typed, before its `=`, that the command does not own.
export function getUndeclaredJSONFlags(
  argv: readonly string[],
  flags: CommandFlags,
): readonly string[] {
  const terminator = argv.indexOf('--');
  const words = terminator === -1 ? argv : argv.slice(0, terminator);

  const command = flags.get(
    pickLeadingCommandPath(pickCommandWords(words), flags.keys()).join(' '),
  );

  const owned = new Set(
    (command?.fields ?? []).flatMap((field) => {
      if (field.positional) {
        return [];
      }

      return field.type === 'boolean' ? [field.flag, `no-${field.flag}`] : [field.flag];
    }),
  );

  return words.flatMap((word) => {
    const typed = word.split('=')[0] ?? word;

    return jsonFlag.test(word) && !owned.has(typed.slice(2)) ? [typed] : [];
  });
}

// A global flag that takes a value, whose next word is that value and no command word.
const valueFlags = new Set(
  Object.entries(globalArgs).flatMap(([name, arg]) =>
    arg.type === 'boolean' ? [] : [`--${kebabnize(name)}`],
  ),
);

// The words that may name the command: no flag, and no value of a global flag before it.
function pickCommandWords(words: readonly string[]): readonly string[] {
  return words.filter(
    (word, index) => !word.startsWith('-') && !valueFlags.has(words[index - 1] ?? ''),
  );
}
