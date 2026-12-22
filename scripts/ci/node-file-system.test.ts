import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { createTempDir } from '@zgeoff/testing/fs';
import { nodeFileSystem } from './node-file-system.ts';

function setupTest() {
  const directory = createTempDir('node-file-system').path;

  return { directory };
}

test('it writes a file in folders it creates and reads it back as text and bytes', async () => {
  const ctx = setupTest();
  const path = join(ctx.directory, 'kettle/spout/water.txt');

  await nodeFileSystem.writeText(path, 'hot\n');
  await nodeFileSystem.appendText(path, 'steam\n');

  const text = await nodeFileSystem.readText(path);
  const bytes = await nodeFileSystem.readBytes(path);

  expect(text).toBe('hot\nsteam\n');
  expect(bytes).toStrictEqual(new TextEncoder().encode('hot\nsteam\n'));
});

test('it lists a folder it created and probes a path before and after its removal', async () => {
  const ctx = setupTest();
  const folder = join(ctx.directory, 'cups/blue');

  await nodeFileSystem.createDirectory(folder);

  const listed = await nodeFileSystem.readDirectory(join(ctx.directory, 'cups'));
  const before = await nodeFileSystem.probePath(folder);

  await nodeFileSystem.removePath(join(ctx.directory, 'cups'));

  const after = await nodeFileSystem.probePath(folder);

  expect(listed).toStrictEqual(['blue']);
  expect(before).toBeTrue();
  expect(after).toBeFalse();
});

test('it lists only the folders in a folder', async () => {
  const ctx = setupTest();

  await nodeFileSystem.createDirectory(join(ctx.directory, 'cups'));
  await nodeFileSystem.writeText(join(ctx.directory, 'tea.txt'), 'green\n');

  const names = await nodeFileSystem.readFolderNames(ctx.directory);

  expect(names).toStrictEqual(['cups']);
});

test('it rejects a probe of a path below a file', async () => {
  const ctx = setupTest();

  await nodeFileSystem.writeText(join(ctx.directory, 'tea.txt'), 'green\n');

  await expect(nodeFileSystem.probePath(join(ctx.directory, 'tea.txt/leaf'))).rejects.toMatchObject(
    {
      code: 'ENOTDIR',
    },
  );
});

test('it removes a missing path with no error', async () => {
  const ctx = setupTest();

  await nodeFileSystem.removePath(join(ctx.directory, 'teapot'));

  const exists = await nodeFileSystem.probePath(join(ctx.directory, 'teapot'));

  expect(exists).toBeFalse();
});
