import { expect, mock, test } from 'bun:test';
import { replaceFile } from './replace-file.ts';

function setupTest() {
  const refusal = Object.assign(new Error('EPERM: operation not permitted'), { code: 'EPERM' });

  return {
    refusal,
    rename: mock(() => Promise.resolve()).mockImplementationOnce(() => Promise.reject(refusal)),
  };
}

test('it moves the file once a reader on win32 lets go of the target', async () => {
  const ctx = setupTest();

  await replaceFile('shelf.tmp', 'shelf.json', { rename: ctx.rename, platform: 'win32' });

  expect(ctx.rename.mock.calls).toHaveLength(2);
});

test('it rejects at once on linux', async () => {
  const ctx = setupTest();

  await expect(
    replaceFile('shelf.tmp', 'shelf.json', { rename: ctx.rename, platform: 'linux' }),
  ).rejects.toBe(ctx.refusal);
});

test('it rejects at once on win32 when the file to move is missing', async () => {
  const missing = Object.assign(new Error('ENOENT: no such file'), { code: 'ENOENT' });

  await expect(
    replaceFile('shelf.tmp', 'shelf.json', {
      rename: () => Promise.reject(missing),
      platform: 'win32',
    }),
  ).rejects.toBe(missing);
});
