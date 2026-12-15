import { WringerError } from '@wringer/core';
import { buildUsageMessage } from '@zgeoff/gunshi-schema';
import type { FlagIssue } from '@zgeoff/gunshi-schema';

// The usage error of a command line: one line for its message, and each problem as an issue. The
// hint names a command that helps put the line right.
export function buildUsageError(issues: readonly FlagIssue[], hint?: string): WringerError {
  return new WringerError('usage', {
    message: buildUsageMessage(issues),
    issues: issues.map((issue) => {
      const { path, ...rest } = issue;

      return path === undefined ? rest : { ...rest, path: [...path] };
    }),
    ...(hint === undefined ? {} : { hint }),
  });
}
