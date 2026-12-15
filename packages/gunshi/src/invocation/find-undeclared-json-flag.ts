import type { CommandFlags } from '../gunshi-commands/build-command-flags.ts';
import { pickLeadingCommandPath } from './pick-leading-command-path.ts';

const jsonFlag = /^--(?:no-)?json(?:=.*)?$/u;

// Every command prints JSON unless asked for text, so wringer has no `--json` flag. gunshi would
// print its own JSON help for `--help --json`, so the line is refused before gunshi reads it. A
// command that declares its own `--json` takes it. The flag as typed, before its `=`, or null.
export function findUndeclaredJSONFlag(
  argv: readonly string[],
  flags: CommandFlags,
): string | null {
  const terminator = argv.indexOf('--');
  const words = terminator === -1 ? argv : argv.slice(0, terminator);
  const typed = words.find((word) => jsonFlag.test(word));

  if (typed === undefined) {
    return null;
  }

  const command = flags.get(pickLeadingCommandPath(argv, flags.keys()).join(' '));
  const declared = command?.fields.some((field) => field.flag === 'json') ?? false;

  return declared ? null : (typed.split('=')[0] ?? typed);
}
