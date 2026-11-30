import { expect, test } from 'bun:test';
import { collectIndexEntries } from './collect-index-entries.ts';

test('it keeps each entry with its path and its bytes', () => {
  const staged = Buffer.from(
    '100644 1111111111111111111111111111111111111111 0\tsrc/cart/add.ts\0' +
      '100755 2222222222222222222222222222222222222222 0\tbin/run\0',
  );

  expect(collectIndexEntries(staged, { ignore: [], exclude: [] })).toStrictEqual([
    {
      path: 'src/cart/add.ts',
      bytes: Buffer.from('100644 1111111111111111111111111111111111111111 0\tsrc/cart/add.ts'),
    },
    {
      path: 'bin/run',
      bytes: Buffer.from('100755 2222222222222222222222222222222222222222 0\tbin/run'),
    },
  ]);
});

test('it keeps a tab inside a path', () => {
  const staged = Buffer.from('100644 1111111111111111111111111111111111111111 0\tsrc/a\tb.ts\0');

  expect(
    collectIndexEntries(staged, { ignore: [], exclude: [] }).map((entry) => entry.path),
  ).toStrictEqual(['src/a\tb.ts']);
});

test.each([
  ['an ignore glob matches', { ignore: ['**/*.md'], exclude: [] }, ['src/cart/add.ts']],
  [
    'an excluded folder holds',
    { ignore: [], exclude: ['.wringer'] },
    ['src/cart/add.ts', 'docs/cart.md'],
  ],
  [
    'an excluded folder named with a trailing slash holds',
    { ignore: [], exclude: ['.wringer/'] },
    ['src/cart/add.ts', 'docs/cart.md'],
  ],
  [
    'an excluded path names',
    { ignore: [], exclude: ['src/cart/add.ts'] },
    ['docs/cart.md', '.wringer/body.md'],
  ],
  [
    'a folder whose name starts with an excluded name holds',
    { ignore: [], exclude: ['src/cart/add'] },
    ['src/cart/add.ts', 'docs/cart.md', '.wringer/body.md'],
  ],
])('it leaves out only a path %s', (_why, filter, expected) => {
  const staged = Buffer.from(
    '100644 1111111111111111111111111111111111111111 0\tsrc/cart/add.ts\0' +
      '100644 2222222222222222222222222222222222222222 0\tdocs/cart.md\0' +
      '100644 3333333333333333333333333333333333333333 0\t.wringer/body.md\0',
  );

  expect(collectIndexEntries(staged, filter).map((entry) => entry.path)).toStrictEqual(expected);
});
