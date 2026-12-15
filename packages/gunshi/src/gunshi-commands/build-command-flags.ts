import { WringerError } from '@wringer/core';
import type { CommandInfo, Wringer } from '@wringer/core';
import { buildGunshiFlags } from '@zgeoff/gunshi-schema';
import type { GunshiFlags } from '@zgeoff/gunshi-schema';
import { z } from 'zod';
import { reservedFlags } from './constants.ts';

// The flags of each command, by the words of its path joined with spaces.
export type CommandFlags = ReadonlyMap<string, GunshiFlags>;

const built = new WeakMap<Wringer, CommandFlags>();

// Every command's flags, built once before any word is parsed, so a registry the CLI cannot turn
// into flags throws here, whichever command the caller named. A later call for the same registry,
// such as `lint`'s, reuses them.
export function buildCommandFlags(wringer: Wringer): CommandFlags {
  const known = built.get(wringer);

  if (known !== undefined) {
    return known;
  }

  const flags: CommandFlags = new Map(
    [...wringer.commands.values()].map((command) => {
      const path = command.info.path.join(' ');
      const own = buildFlags(command.info, path);
      const reserved = own.fields.find((field) => reservedFlags.includes(field.flag));

      if (reserved !== undefined) {
        throw new WringerError('usage', {
          message: `The command \`${path}\` declares an argument \`${reserved.field}\`, and every command takes the global flag \`--${reserved.flag}\`.`,
          hint: 'Rename the argument.',
        });
      }

      return [path, own];
    }),
  );

  built.set(wringer, flags);

  return flags;
}

function buildFlags(info: CommandInfo, path: string): GunshiFlags {
  try {
    const jsonSchema = z.toJSONSchema(info.args, { io: 'input', unrepresentable: 'any' });

    return buildGunshiFlags(jsonSchema, { positionals: info.positionals ?? [] });
  } catch (error) {
    throw new WringerError('usage', {
      message: `The command \`${path}\` has arguments that make no flags: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
}
