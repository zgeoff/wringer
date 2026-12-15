import { prepareArgs } from '@wringer/core';
import type { RegisteredCommand, Wringer, WringerError } from '@wringer/core';
import { toFlagIssues } from '@zgeoff/gunshi-schema';
import invariant from 'tiny-invariant';
import { match } from 'ts-pattern';
import type { CommandFlags } from '../gunshi-commands/build-command-flags.ts';
import type { Invocation } from '../gunshi-commands/build-gunshi-commands.ts';
import { buildUsageError } from '../invocation/build-usage-error.ts';
import { resolveInvocation } from '../invocation/resolve-invocation.ts';
import { formatUsageIssue } from '../output/format-usage-issue.ts';

// Why one command of the skill would fail before it ran, or null when it would run: the words go
// through the CLI's own parser, the arguments through the command's schema, and a feature or a
// target it names must be one the registry declares.
export async function resolveCommandProblem(
  wringer: Wringer,
  flags: CommandFlags,
  argv: readonly string[],
): Promise<string | null> {
  const parsed = await resolveInvocation(wringer, flags, argv);

  return match(parsed)
    .with({ kind: 'printed' }, () => null)
    .with({ kind: 'failed' }, (failed) => formatUsageProblems(failed.error))
    .with({ kind: 'invoked' }, (invoked) =>
      findInvocationProblem(wringer, flags, invoked.invocation),
    )
    .exhaustive();
}

// A line with several problems names each one, since the error's message only counts them.
function formatUsageProblems(error: WringerError): string {
  return error.issues === undefined || error.issues.length < 2
    ? error.message
    : error.issues.map((issue) => formatUsageIssue(issue)).join(' ');
}

function findInvocationProblem(
  wringer: Wringer,
  flags: CommandFlags,
  invocation: Invocation,
): string | null {
  const command = wringer.commands.get(invocation.path.join(' '));

  invariant(command, 'gunshi invoked a command that the registry lacks.');

  const prepared = prepareArgs(command.info.args, invocation.raw, () => null);

  if (!prepared.ok) {
    const fields = flags.get(invocation.path.join(' '))?.fields ?? [];

    return formatUsageProblems(buildUsageError(toFlagIssues(fields, prepared.issues ?? [])));
  }

  return findNameProblem(wringer, command, invocation);
}

// A built-in command, such as `use` or `done`, takes the feature and the target as its own
// arguments; a repo command's argument of that name means something of the repo's.
function findNameProblem(
  wringer: Wringer,
  command: RegisteredCommand,
  invocation: Invocation,
): string | null {
  const own = command.kind === 'builtin' ? invocation.raw : {};
  const feature = invocation.globals.feature ?? findText(own, 'feature');
  const target = invocation.globals.target ?? findText(own, 'target');

  if (feature !== undefined && !wringer.features.some((entry) => entry.name === feature)) {
    return `The feature map has no feature named ${feature}.`;
  }

  if (target !== undefined && !wringer.targets.has(target)) {
    return `The repo has no target named ${target}.`;
  }

  return null;
}

function findText(raw: Readonly<Record<string, unknown>>, key: string): string | undefined {
  const value = raw[key];

  return typeof value === 'string' ? value : undefined;
}
