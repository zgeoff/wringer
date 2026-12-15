import { expect, test } from 'bun:test';
import { formatUsageIssue } from './format-usage-issue.ts';

test.each([
  [{ flag: '--shelf', message: 'Give it a value.' }, '--shelf: Give it a value.'],
  [{ positional: 'item', message: 'Give it as a word.' }, '<item>: Give it as a word.'],
  [
    { flag: '--address', path: ['rows', 0, 'town'], message: 'Give text.' },
    '--address at rows.0.town: Give text.',
  ],
  [{ path: ['counter'], message: 'Leave it out.' }, 'counter: Leave it out.'],
  [{ message: 'The command takes no argument `prod`.' }, 'The command takes no argument `prod`.'],
])('it formats the issue %p as one line', (issue, line) => {
  expect(formatUsageIssue(issue)).toBe(line);
});
