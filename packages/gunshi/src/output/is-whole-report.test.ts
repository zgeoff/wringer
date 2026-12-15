import { expect, test } from 'bun:test';
import { isWholeReport } from './is-whole-report.ts';

test.each([
  { path: ['report'], mode: 'human' as const, expected: true },
  { path: ['report'], mode: 'json' as const, expected: false },
  { path: ['report'], mode: 'brief' as const, expected: false },
  { path: ['guide'], mode: 'human' as const, expected: false },
  { path: ['orders', 'report'], mode: 'human' as const, expected: false },
])('it answers $expected for `$path` printed as $mode', (row) => {
  expect(isWholeReport(row.path, row.mode)).toBe(row.expected);
});
