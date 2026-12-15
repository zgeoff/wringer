import type { UsageIssue } from '../envelope/envelope.ts';
import type { ArgsResult, CommandInfo } from '../types.ts';
import { WringerError } from '../wringer-error.ts';

// Builds the usage error for arguments a command's schema refused, in the words of the caller's
// own interface, such as a CLI that names the flag of each field.
export type ArgIssuesDescriber = (
  path: readonly string[],
  issues: readonly UsageIssue[],
) => WringerError;

interface ArgsSource {
  readonly command: { readonly info: Pick<CommandInfo, 'path'> };
  readonly session: { readonly describeArgIssues?: ArgIssuesDescriber | undefined };
}

// The prepared command, or a throw of the usage error for the arguments its schema refused.
export function getPrepared<Prepared>(source: ArgsSource, result: ArgsResult<Prepared>): Prepared {
  if (result.ok) {
    return result.prepared;
  }

  if (result.issues === undefined) {
    throw new WringerError('usage', { message: result.message });
  }

  throw (
    source.session.describeArgIssues?.(source.command.info.path, result.issues) ??
    new WringerError('usage', { message: result.message, issues: result.issues })
  );
}
