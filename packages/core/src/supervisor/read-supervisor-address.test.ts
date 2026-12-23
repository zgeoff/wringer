import { expect, test } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createTempDir } from '@zgeoff/testing/fs';
import { buildPipeAddress } from './build-pipe-address.ts';
import { readSupervisorAddress } from './read-supervisor-address.ts';

function setupTest() {
  return { socket: join(createTempDir('supervisor-address').path, 'sock') };
}

test('it connects to the socket itself on linux', async () => {
  const ctx = setupTest();

  const address = await readSupervisorAddress(ctx.socket, 'linux');

  expect(address).toStrictEqual({ path: ctx.socket, pipeKey: null });
});

test('it reads the pipe and its key from the file on win32', async () => {
  const ctx = setupTest();
  const written = buildPipeAddress('3f0e6c1a-7b1d-4a53-9c55-0d8f2b6f4e11', 'shelf-key');

  await writeFile(ctx.socket, JSON.stringify(written));

  const address = await readSupervisorAddress(ctx.socket, 'win32');

  expect(address).toStrictEqual({ path: written.pipe, pipeKey: 'shelf-key' });
});

test('it rejects with ENOENT on win32 when the file is gone', async () => {
  const ctx = setupTest();

  await expect(readSupervisorAddress(ctx.socket, 'win32')).rejects.toMatchObject({
    code: 'ENOENT',
  });
});
