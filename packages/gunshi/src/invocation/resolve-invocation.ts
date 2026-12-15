import { WringerError } from '@wringer/core';
import type { Wringer } from '@wringer/core';
import { cli, isArgsValidationError, isCommandNotFoundError } from 'gunshi';
import type { CommandContext } from 'gunshi';
import type { CommandFlags } from '../gunshi-commands/build-command-flags.ts';
import { buildGunshiCommands } from '../gunshi-commands/build-gunshi-commands.ts';
import type { InvokeResult } from '../gunshi-commands/build-gunshi-commands.ts';
import { globalArgs } from '../gunshi-commands/constants.ts';
import { mergeGlobalFlags } from '../gunshi-commands/merge-global-flags.ts';
import { resolveInvokeResult } from '../gunshi-commands/resolve-invoke-result.ts';
import { buildUsageError } from './build-usage-error.ts';
import { findUndeclaredJSONFlag } from './find-undeclared-json-flag.ts';
import { getValuedBuiltInFlags } from './get-valued-built-in-flags.ts';
import type { ParsedInvocation } from './pick-cli-outcome.ts';
import { pickCommandName } from './pick-command-name.ts';
import { pickLeadingCommandPath } from './pick-leading-command-path.ts';

// gunshi only records the invocation; the command runs after `cli` returns, so a gunshi parse error
// and a command error never mix. gunshi resolves the command path before it checks the flags, so a
// flag error still names the command.
export async function resolveInvocation(
  wringer: Wringer,
  flags: CommandFlags,
  argv: readonly string[],
): Promise<ParsedInvocation> {
  let invoked: InvokeResult | null = null;
  let commandPath: readonly string[] = [];
  const valued = getValuedBuiltInFlags(argv);

  if (valued.length > 0) {
    return {
      kind: 'failed',
      command: pickCommandName(pickLeadingCommandPath(argv, flags.keys()), argv),
      error: buildUsageError(
        valued.map((flag) => ({ flag, message: 'It takes no value. Write the flag alone.' })),
      ),
    };
  }

  const jsonFlag = findUndeclaredJSONFlag(argv, flags);

  if (jsonFlag !== null) {
    return {
      kind: 'failed',
      command: pickCommandName(pickLeadingCommandPath(argv, flags.keys()), argv),
      error: buildUsageError([
        { flag: jsonFlag, message: 'JSON is already the default. Drop the flag.' },
      ]),
    };
  }

  const subCommands = buildGunshiCommands(wringer, flags, (result) => {
    invoked = result;
  });

  // gunshi runs no command whose line it refuses, and hands the refusal to this hook with the
  // parsed line of the command it found. An unknown command has no flags to read.
  const readRefusal = async (ctx: Readonly<CommandContext>, error: Error): Promise<void> => {
    if (!(error instanceof AggregateError) || error.errors.some(isCommandNotFoundError)) {
      return;
    }

    const own = flags.get(ctx.commandPath.join(' '));

    invoked = await resolveInvokeResult(
      {
        cliName: wringer.name,
        path: ctx.commandPath,
        flags: own === undefined ? { args: ctx.args, fields: [] } : mergeGlobalFlags(own),
      },
      {
        tokens: ctx.tokens,
        values: ctx.values,
        explicit: ctx.explicit,
        rest: ctx.rest,
        validationError: error,
      },
    );
  };

  try {
    const printed = await cli(
      [...argv],
      {
        name: wringer.name,

        // The root declares the format flags, so gunshi reads `--human` and `--brief` there as
        // it does for each command.
        args: {
          human: globalArgs.human,
          brief: globalArgs.brief,
        },
        run: () => {
          throw new WringerError('usage', {
            message: 'Name a command.',
            issues: [{ message: 'The line names no command. Write one after the program name.' }],
            hint: `Run \`${wringer.name} --help\` to list them.`,
          });
        },
      },
      {
        name: wringer.name,
        subCommands,
        strict: true,
        usageSilent: true,
        renderHeader: null,
        renderValidationErrors: null,
        onBeforeCommand: (ctx) => {
          commandPath = ctx.commandPath;
        },
        onErrorCommand: async (ctx, error) => {
          commandPath = ctx.commandPath;

          await readRefusal(ctx, error);
        },
      },
    );

    return pickParsedInvocation(invoked, printed, pickCommandName(commandPath, argv));
  } catch (error) {
    const command = pickCommandName(commandPath, argv);

    return invoked === null
      ? { kind: 'failed', command, error: toUsageError(error, wringer.name) }
      : pickParsedInvocation(invoked, undefined, command);
  }
}

// gunshi ran no command when it printed help or a version.
function pickParsedInvocation(
  invoked: InvokeResult | null,
  printed: string | undefined,
  command: string,
): ParsedInvocation {
  if (invoked === null) {
    return { kind: 'printed', text: `${printed ?? ''}\n` };
  }

  if (invoked.kind === 'refused') {
    return { kind: 'failed', command, error: invoked.error };
  }

  return { kind: 'invoked', invocation: invoked.invocation };
}

// gunshi rejects with an AggregateError for a line it cannot resolve to a command, with one error
// per problem.
function toUsageError(error: unknown, cliName: string): WringerError {
  if (error instanceof WringerError) {
    return error;
  }

  const problems: readonly unknown[] = error instanceof AggregateError ? error.errors : [error];

  return buildUsageError(
    problems.map((problem) => {
      const text = problem instanceof Error ? problem.message : String(problem);
      const rawName = isArgsValidationError(problem) ? problem.values['rawName'] : undefined;

      if (typeof rawName === 'string') {
        const rest = text.replace(/^Unknown option: /u, '');

        // gunshi's message holds only the flag then, which says nothing of the problem.
        return {
          flag: rawName,
          message: rest === rawName ? 'The command takes no such flag.' : rest,
        };
      }

      return { message: text.endsWith('.') ? text : `${text}.` };
    }),
    `Run \`${cliName} --help\` to list the commands.`,
  );
}
