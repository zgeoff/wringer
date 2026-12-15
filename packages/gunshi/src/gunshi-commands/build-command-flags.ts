import { WringerError } from '@wringer/core';
import type { CommandInfo, Wringer } from '@wringer/core';
import { buildGunshiFlags } from '@zgeoff/gunshi-schema';
import type { GunshiFlags } from '@zgeoff/gunshi-schema';
import { z } from 'zod';
import { reservedFlags } from './constants.ts';

// The flags of each command, by the words of its path joined with spaces.
export type CommandFlags = ReadonlyMap<string, GunshiFlags>;

// Every command's flags, built once before any word is parsed, so a registry the CLI cannot turn
// into flags throws here, whichever command the caller named.
export function buildCommandFlags(wringer: Wringer): CommandFlags {
  return new Map(
    [...wringer.commands.values()].map((command) => {
      const path = command.info.path.join(' ');
      const flags = buildFlags(command.info, path);
      const reserved = flags.fields.find((field) => reservedFlags.includes(field.flag));

      if (reserved !== undefined) {
        throw new WringerError('usage', {
          message: `The command \`${path}\` declares an argument \`${reserved.field}\`, and every command takes the global flag \`--${reserved.flag}\`.`,
          hint: 'Rename the argument.',
        });
      }

      return [path, flags];
    }),
  );
}

function buildFlags(info: CommandInfo, path: string): GunshiFlags {
  const jsonSchema = z.toJSONSchema(info.args, { io: 'input', unrepresentable: 'any' });

  try {
    return buildGunshiFlags(jsonSchema, { positionals: info.positionals ?? [] });
  } catch (error) {
    throw new WringerError('usage', {
      message: `The command \`${path}\` has arguments that make no flags: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
}
