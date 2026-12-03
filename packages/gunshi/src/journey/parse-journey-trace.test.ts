import { expect, test } from 'bun:test';
import { parseJourneyTrace } from './parse-journey-trace.ts';

test("it reads each traced command with its line, and leaves out the script's own traps", () => {
  const text = [
    '++7: WRINGER_JOURNEY_LINE=7',
    '++7: bun verify kettle read --get celsius',
    '+7: TEMP=100',
    '++8: WRINGER_JOURNEY_LINE=8',
    "+8: '[' 100 -gt 90 ']'",
    '++9: wringer_status=1',
    '++9: set +x',
    '',
  ].join('\n');

  expect(parseJourneyTrace(text)).toStrictEqual([
    { line: 7, text: 'bun verify kettle read --get celsius' },
    { line: 7, text: 'TEMP=100' },
    { line: 8, text: "'[' 100 -gt 90 ']'" },
  ]);
});
