import { expect, test } from 'bun:test';
import { parseExpectedData } from './parse-expected-data.ts';

test.each<{ text: string; value: unknown }>([
  { text: '{"rows":[{"count":1}]}', value: { rows: [{ count: 1 }] } },
  { text: 'null', value: null },
  { text: '"1"', value: '1' },
])('#parseExpectedData reads $text', (row) => {
  expect(parseExpectedData(row.text)).toStrictEqual({ value: row.value });
});

test('#parseExpectedData refuses text that is not JSON with a usage error', () => {
  expect(parseExpectedData('{rows: 1}')).toMatchObject({
    code: 'usage',
    message: expect.stringMatching(/^`--expect-data` is not valid JSON: /u),
  });
});
