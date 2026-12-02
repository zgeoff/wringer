import type { ArgToken } from 'gunshi';
import { kebabnize } from 'gunshi/utils';
import type { GunshiArgs } from './build-gunshi-args.ts';

// gunshi keeps only the last value of a flag that takes one, so `--until-url a --until-url b` would
// drop `a` unseen. A flag that takes a list repeats; `--<flag>` and `--no-<flag>` are one flag.
export function collectRepeatedFlags(
  tokens: readonly ArgToken[],
  args: GunshiArgs,
): readonly string[] {
  const singleFlags = new Map(
    Object.entries(args).flatMap(([name, schema]) => {
      if (schema.type === 'positional' || schema.multiple === true) {
        return [];
      }

      const flag = `--${kebabnize(name)}`;

      return schema.type === 'boolean'
        ? [[flag, flag] as const, [`--no-${kebabnize(name)}`, flag] as const]
        : [[flag, flag] as const];
    }),
  );

  const given = tokens.flatMap((token) => {
    const flag = token.kind === 'option' ? singleFlags.get(token.rawName ?? '') : undefined;

    return flag === undefined ? [] : [flag];
  });

  return [...new Set(given.filter((flag, index) => given.indexOf(flag) !== index))];
}
