import { WringerError, parseDataPath, parseExpectedData } from '@wringer/core';
import { readFlagInput } from '@zgeoff/gunshi-schema';
import type { GunshiFlags, ParsedFlags } from '@zgeoff/gunshi-schema';
import { kebabnize } from 'gunshi/utils';
import { z } from 'zod';
import { buildUsageError } from '../invocation/build-usage-error.ts';
import { toAdvisedIssues } from '../invocation/to-advised-issues.ts';
import type { GlobalFlags, InvokeResult } from './build-gunshi-commands.ts';
import type { InvokeRequest } from './invoke-request.ts';

// Words that gunshi parsed but the command cannot take are a usage failure, not an exception.
// `parsed` holds gunshi's own refusals too, when it refused the line before the command ran.
export async function resolveInvokeResult(
  request: InvokeRequest,
  parsed: ParsedFlags,
): Promise<InvokeResult> {
  const hint = `Run \`${[request.cliName, ...request.path].join(' ')} --help\` to see its arguments.`;

  const read = await readFlagInput(request.flags, parsed, {
    // No flag of a command reads a file.
    readTextFile: () => Promise.reject(new Error('No flag reads a file.')),
  });

  if (read.kind === 'usage') {
    return {
      kind: 'refused',
      error: buildUsageError(toAdvisedIssues(read.issues, parsed.validationError), hint),
    };
  }

  const globals = parseGlobalFlags(request.flags, parsed, hint);

  if (globals instanceof WringerError) {
    return { kind: 'refused', error: globals };
  }

  return { kind: 'invoked', invocation: { path: request.path, raw: read.input, globals } };
}

// Each message says how to put the flag right, since zod's own wording does not.
const globalFlagAdvice: Readonly<Record<string, string>> = {
  target: 'Give it the name of a target, not an empty value.',
  feature: 'Give it the name of a feature, not an empty value.',
  timeoutMs: 'Give it a whole number of milliseconds from 1 to 2147483647.',
  get: "Give it a path of the command's data, such as `rows[0].id`.",
  expectData: 'Give it JSON text, such as `{"ok":true}`.',
};

const globalFlagsSchema = z.strictObject({
  target: z.string().min(1).optional(),
  feature: z.string().min(1).optional(),

  // A longer delay overflows the 32 bits a timer keeps, and the deadline then fires at once.
  timeoutMs: z.number().int().positive().max(2_147_483_647).optional(),
  get: z.string().optional(),
  expectData: z.string().optional(),
});

// A command that declares its own `--target` or `--feature`, such as `use`, keeps it as an
// argument; the global flag applies to every other command.
function parseGlobalFlags(
  flags: GunshiFlags,
  parsed: Pick<ParsedFlags, 'values' | 'explicit'>,
  hint: string,
): GlobalFlags | WringerError {
  const own = new Set(flags.fields.map((field) => field.flag));

  const given = Object.fromEntries(
    Object.keys(globalFlagsSchema.shape).flatMap((name) =>
      own.has(kebabnize(name)) || parsed.explicit[name] !== true
        ? []
        : [[name, parsed.values[name]] as const],
    ),
  );

  const checked = globalFlagsSchema.safeParse(given);

  if (!checked.success) {
    return buildUsageError(
      checked.error.issues.map((issue) => {
        const name = String(issue.path[0]);

        return {
          flag: `--${kebabnize(name)}`,
          message: globalFlagAdvice[name] ?? 'Give it a value of the kind the flag takes.',
        };
      }),
      hint,
    );
  }

  const { get, expectData, ...rest } = checked.data;
  const path = get === undefined ? undefined : parseDataPath(get);
  const expected = expectData === undefined ? undefined : parseExpectedData(expectData);

  if (path instanceof WringerError) {
    return path;
  }

  if (expected instanceof WringerError) {
    return expected;
  }

  return { ...rest, get: path, expectData: expected };
}
