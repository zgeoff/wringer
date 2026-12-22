import { expect, test } from 'bun:test';
import { hasRepeatedKey } from './has-repeated-key.ts';

test.each([
  { text: '{"a":1,"a":2}', expected: true },
  { text: '[{"b":{"a" : 1,"a":null}}]', expected: true },
  { text: '{"a":{"a":1},"b":["a","a"]}', expected: false },
  { text: String.raw`{"a":"\"a\":1"}`, expected: false },
  { text: '3', expected: false },
])('it answers $expected for $text', (row) => {
  expect(hasRepeatedKey(row.text, JSON.parse(row.text))).toBe(row.expected);
});
