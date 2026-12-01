import { z } from 'zod';
import type { CommandInfo } from '../types.ts';

// The CLI reads these flags on every command, so a command's own argument of the same name would
// take the flag's value and turn the check off without a word.
const reservedArgNames = new Set(['get', 'expectData']);

// The first command, with the name, whose arguments hold a reserved name, a union's branches
// included.
export function findReservedArg(
  infos: readonly CommandInfo[],
): { readonly path: string; readonly name: string } | undefined {
  for (const info of infos) {
    const jsonSchema = z.toJSONSchema(info.args, { io: 'input', unrepresentable: 'any' });
    const name = collectArgNames(jsonSchema).find((argName) => reservedArgNames.has(argName));

    if (name !== undefined) {
      return { path: info.path.join(' '), name };
    }
  }

  return undefined;
}

const objectJSONSchema = z.looseObject({
  properties: z.record(z.string(), z.unknown()).default({}),
  oneOf: z.array(z.unknown()).default([]),
  anyOf: z.array(z.unknown()).default([]),
});

function collectArgNames(jsonSchema: unknown): string[] {
  const parsed = objectJSONSchema.safeParse(jsonSchema);

  if (!parsed.success) {
    return [];
  }

  return [
    ...Object.keys(parsed.data.properties),
    ...[...parsed.data.oneOf, ...parsed.data.anyOf].flatMap((branch) => collectArgNames(branch)),
  ];
}
