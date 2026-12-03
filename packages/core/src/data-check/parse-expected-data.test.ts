import { expect, test } from 'bun:test';
import { parseExpectedData } from './parse-expected-data.ts';

test.each<{ text: string; value: unknown }>([
  { text: '{"rows":[{"count":1}]}', value: { rows: [{ count: 1 }] } },
  { text: 'null', value: null },
  { text: '"1"', value: '1' },
])('#parseExpectedData reads $text', (row) => {
  expect(parseExpectedData(row.text)).toStrictEqual({ value: row.value });
});

test('#parseExpectedData refuses text that is not JSON with a usage error that never quotes it', () => {
  const error = parseExpectedData('syntheticrunonlysecret');

  expect({
    code: error instanceof Error ? error.code : null,
    message: error instanceof Error ? error.message : null,
  }).toStrictEqual({ code: 'usage', message: 'The `--expect-data` value is not valid JSON.' });
});
