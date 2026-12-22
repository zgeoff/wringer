import { expect, test } from 'bun:test';
import { formatSocketLine } from './format-socket-line.ts';

test.each([
  ['a line separator', 'one\u{2028}two'],
  ['a paragraph separator', 'one\u{2029}two'],
  ['a line feed and a carriage return', 'one\n\rtwo'],
])('it writes %s so no reader ends the line there, and it parses back', (_name, text) => {
  const line = formatSocketLine({ text });

  expect(line).not.toMatch(/[\n\r\u{2028}\u{2029}]/u);
  expect(JSON.parse(line)).toStrictEqual({ text });
});
