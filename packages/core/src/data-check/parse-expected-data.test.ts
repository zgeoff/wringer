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

test('#parseExpectedData gives the refusal one issue on --expect-data', () => {
  const error = parseExpectedData('{');
  const issues = error instanceof Error ? error.issues : null;

  expect(issues).toStrictEqual([
    {
      flag: '--expect-data',
      message:
        'The `--expect-data` value is not valid JSON. Quote the JSON for the shell, such as `--expect-data \'{"rows":[{"n":1}]}\'`.',
    },
  ]);
});
