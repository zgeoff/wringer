import { expect, test } from 'bun:test';
import { findStatementSpan } from './find-statement-span.ts';

test.each([
  ['a plain line', 2, { startLine: 2, endLine: 2, text: 'echo hot' }],
  [
    'the last line of a pipeline over two lines',
    4,
    { startLine: 3, endLine: 4, text: 'false |\n  cat' },
  ],
  ['a line inside an if', 6, { startLine: 6, endLine: 6, text: 'false' }],
  ['a blank line', 8, null],
  [
    'a subshell that ends a pipeline',
    10,
    { startLine: 9, endLine: 10, text: 'false |\n  ( cat )' },
  ],
  ['a group on the right of &&', 12, { startLine: 11, endLine: 13, text: 'true && {\n  false\n}' }],
])('it finds the statement of %s', (_case, line, span) => {
  const script = [
    '',
    'echo hot',
    'false |',
    '  cat',
    'if true; then',
    '  false',
    'fi',
    '',
    'false |',
    '  ( cat )',
    'true && {',
    '  false',
    '}',
    '',
  ].join('\n');

  expect(findStatementSpan(script, line)).toStrictEqual(span);
});
