import type { GunshiFlags } from '@zgeoff/gunshi-schema';
import { kebabnize } from 'gunshi/utils';
import { globalArgs } from './constants.ts';

// A command's own flag drops the global one of its name, in kebab case, so `use --target` sets the
// target for later commands. gunshi assigns positionals in key order, so the command's come last.
export function mergeGlobalFlags(own: GunshiFlags): GunshiFlags {
  const ownNames = new Set(Object.keys(own.args).map((name) => kebabnize(name)));

  return {
    fields: own.fields,
    args: {
      ...Object.fromEntries(
        Object.entries(globalArgs).filter(([name]) => !ownNames.has(kebabnize(name))),
      ),
      ...own.args,
    },
  };
}
