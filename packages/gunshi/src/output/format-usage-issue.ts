import type { UsageIssue } from '@wringer/core';
import { formatFlagIssue } from '@zgeoff/gunshi-schema';

// One line for an issue of an envelope: its flag, positional or path, then the problem.
export function formatUsageIssue(issue: UsageIssue): string {
  return formatFlagIssue({
    ...(issue.flag === undefined ? {} : { flag: issue.flag }),
    ...(issue.positional === undefined ? {} : { positional: issue.positional }),
    ...(issue.path === undefined ? {} : { path: issue.path }),
    message: issue.message,
  });
}
