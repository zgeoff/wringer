import { expect, test } from 'bun:test';
import { parseDataPath } from './parse-data-path.ts';

test.each<{ text: string; path: (string | number)[] }>([
  { text: 'replies', path: ['replies'] },
  { text: 'rows[0].short_id', path: ['rows', 0, 'short_id'] },
  { text: 'match.text', path: ['match', 'text'] },
  { text: 'tabs[12]', path: ['tabs', 12] },
  { text: '_private.Row2', path: ['_private', 'Row2'] },
])('#parseDataPath reads $text as $path', (row) => {
  expect(parseDataPath(row.text)).toStrictEqual(row.path);
});

test.each(['', 'rows.', '.rows', 'rows[]', 'rows[-1]', 'rows[0][1]', '2rows', 'rows[0]x', 'a-b'])(
  '#parseDataPath refuses %p with a usage error',
  (text) => {
    expect(parseDataPath(text)).toMatchObject({ code: 'usage' });
  },
);

test('#parseDataPath refuses a path with a usage error that never quotes it', () => {
  const error = parseDataPath('synthetic-run-only-secret');

  expect({
    code: error instanceof Error ? error.code : null,
    message: error instanceof Error ? error.message : null,
  }).toStrictEqual({ code: 'usage', message: 'The `--get` value is not a path into the data.' });
});

test('#parseDataPath gives the refusal one issue on --get', () => {
  const error = parseDataPath('rows[x]');
  const issues = error instanceof Error ? error.issues : null;

  expect(issues).toStrictEqual([
    {
      flag: '--get',
      message:
        'The `--get` value is not a path into the data. Join keys with dots, each with an optional index, such as `rows[0].short_id`.',
    },
  ]);
});
