import { expect, test } from 'bun:test';
import { realpath, symlink, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createTempDir } from '@zgeoff/testing/fs';
import { inspectFile } from './inspect-file.ts';

function setupTest() {
  const root = createTempDir('inspect-file').path;

  return { root };
}

test('it reads a regular file as regular, at its own real path, with its time in whole milliseconds', async () => {
  const ctx = setupTest();

  await writeFile(join(ctx.root, 'note.txt'), 'x');
  await utimes(join(ctx.root, 'note.txt'), 1_793_786_400.1239, 1_793_786_400.1239);

  const facts = await inspectFile(join(ctx.root, 'note.txt'));
  const expectedPath = await realpath(join(ctx.root, 'note.txt'));

  expect(facts).toStrictEqual({
    realPath: expectedPath,
    isRegularFile: true,
    modifiedAtMs: 1_793_786_400_123,
  });
});

test('it reads a symlink as not regular, at its target', async () => {
  const ctx = setupTest();

  await writeFile(join(ctx.root, 'note.txt'), 'x');
  await symlink(join(ctx.root, 'note.txt'), join(ctx.root, 'link.txt'));

  const facts = await inspectFile(join(ctx.root, 'link.txt'));
  const expectedPath = await realpath(join(ctx.root, 'note.txt'));

  expect(facts).toStrictEqual({
    realPath: expectedPath,
    isRegularFile: false,
    modifiedAtMs: expect.any(Number),
  });
});

test('it reads a missing path as null', async () => {
  const ctx = setupTest();

  const facts = await inspectFile(join(ctx.root, 'gone.txt'));

  expect(facts).toBeNull();
});
