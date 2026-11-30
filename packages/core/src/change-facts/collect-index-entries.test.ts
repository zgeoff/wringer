import { expect, test } from 'bun:test';
import { collectIndexEntries } from './collect-index-entries.ts';

test('it keeps each entry with its path and its bytes', () => {
  const staged = Buffer.from(
    '100644 1111111111111111111111111111111111111111 0\tsrc/cart/add.ts\0' +
      '100755 2222222222222222222222222222222222222222 0\tbin/run\0',
  );

  expect(collectIndexEntries(staged, [])).toStrictEqual([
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

  expect(collectIndexEntries(staged, []).map((entry) => entry.path)).toStrictEqual(['src/a\tb.ts']);
});

test('it leaves out each path an ignore glob matches', () => {
  const staged = Buffer.from(
    '100644 1111111111111111111111111111111111111111 0\tsrc/cart/add.ts\0' +
      '100644 2222222222222222222222222222222222222222 0\tdocs/cart.md\0',
  );

  expect(collectIndexEntries(staged, ['**/*.md']).map((entry) => entry.path)).toStrictEqual([
    'src/cart/add.ts',
  ]);
});
