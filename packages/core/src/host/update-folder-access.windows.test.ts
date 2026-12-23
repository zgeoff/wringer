import { expect, onTestFinished, test } from 'bun:test';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createTempDir } from '@zgeoff/testing/fs';
import { runProcess } from './run-process.ts';
import { updateFolderAccess } from './update-folder-access.ts';

function setupTest() {
  const folder = createTempDir('update-folder-access', { cleanup: 'manual' });

  onTestFinished(() => {
    folder.remove();
  });

  return {
    parent: folder.path,
    path: join(folder.path, 'state'),
    runAccessTool: async (...args: readonly string[]) => {
      const result = await runProcess({ argv: ['icacls', ...args] });

      return result.stdout;
    },
  };
}

test('it takes away the access that other accounts had to a file in the folder', async () => {
  const ctx = setupTest();
  const file = join(ctx.path, 'secrets.ndjson');

  await ctx.runAccessTool(ctx.parent, '/grant', '*S-1-1-0:(OI)(CI)R');

  await mkdir(ctx.path);
  await writeFile(file, 'planted');

  const before = await ctx.runAccessTool(file);

  await updateFolderAccess(ctx.path, AbortSignal.timeout(10_000));

  const after = await ctx.runAccessTool(file);

  expect([before.includes('Everyone'), after.includes('Everyone')]).toStrictEqual([true, false]);
});

test('it takes away access that the folder itself gave to other accounts', async () => {
  const ctx = setupTest();
  const file = join(ctx.path, 'secrets.ndjson');

  await mkdir(ctx.path);

  await ctx.runAccessTool(ctx.path, '/grant', '*S-1-1-0:(OI)(CI)R');

  await writeFile(file, 'planted');

  const before = await ctx.runAccessTool(file);

  await updateFolderAccess(ctx.path, AbortSignal.timeout(10_000));

  const after = await ctx.runAccessTool(file);

  expect([before.includes('Everyone'), after.includes('Everyone')]).toStrictEqual([true, false]);
});

test('it lets this account read and write under the folder', async () => {
  const ctx = setupTest();
  const file = join(ctx.path, 'state.json');

  await mkdir(ctx.path);
  await updateFolderAccess(ctx.path, AbortSignal.timeout(10_000));
  await writeFile(file, '{}');

  await expect(Bun.file(file).text()).resolves.toBe('{}');
});
