import type { CommandInfo } from '../types.ts';
import { parseArgProperties } from './parse-arg-properties.ts';

// The CLI reads these flags on every command, so a command's own argument of the same name would
// take the flag's value and turn the check off without a word.
const reservedArgNames = new Set(['get', 'expectData']);

// The first command, with the name, whose arguments hold a reserved name. It reads the names the
// CLI turns into flags, so a union, a named schema or a wrapped field counts as the CLI counts it.
export function findReservedArg(
  infos: readonly CommandInfo[],
): { readonly path: string; readonly name: string } | undefined {
  for (const info of infos) {
    const name = Object.keys(parseArgProperties(info)).find((argName) =>
      reservedArgNames.has(argName),
    );

    if (name !== undefined) {
      return { path: info.path.join(' '), name };
    }
  }

  return undefined;
}
