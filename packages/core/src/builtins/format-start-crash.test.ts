import { expect, test } from 'bun:test';
import { formatStartCrash } from './format-start-crash.ts';

test.each([
  {
    name: 'a reason with no period',
    reason: 'the app exited with code 3',
    expected: 'Run run-1 stopped while it started: the app exited with code 3.',
  },
  {
    name: 'a reason that ends in a period',
    reason: 'The browser that the driver needs is not installed.',
    expected:
      'Run run-1 stopped while it started: The browser that the driver needs is not installed.',
  },
  {
    name: 'no reason',
    reason: null,
    expected: 'Run run-1 stopped while it started: it ended.',
  },
])('it ends the message with one period for $name', (row) => {
  expect(formatStartCrash('run-1', row.reason)).toBe(row.expected);
});
