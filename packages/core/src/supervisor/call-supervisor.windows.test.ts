import { expect, onTestFinished, test } from 'bun:test';
import { once } from 'node:events';
import { writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { createTempDir } from '@zgeoff/testing/fs';
import { buildPipeAddress } from './build-pipe-address.ts';
import { buildPipeProof } from './build-pipe-proof.ts';
import { callSupervisor } from './call-supervisor.ts';

async function setupTest() {
  const socket = join(createTempDir('call-supervisor').path, 'sock');
  const address = buildPipeAddress(crypto.randomUUID(), 'shelf-key');

  await writeFile(socket, JSON.stringify(address));

  return {
    address,
    callStop: (signal = AbortSignal.timeout(5000)) =>
      callSupervisor({
        socket,
        request: { service: 'supervisor', method: 'stop', args: null },
        signal,
      }),
  };
}

test('it sends no request to another program that took the pipe of a dead supervisor', async () => {
  const ctx = await setupTest();

  const received: string[] = [];

  const impostor = createServer((connection) => {
    connection.on('data', (chunk) => {
      received.push(chunk.toString());
      connection.write('{"ok":true,"result":{"pid":1}}\n');
    });
  });

  onTestFinished(() => {
    impostor.close();
  });

  impostor.listen(ctx.address.pipe);

  await once(impostor, 'listening');

  await expect(ctx.callStop()).rejects.toMatchObject({ code: 'not-running' });

  expect(received.join('')).toMatch(/^[\da-f-]{36}\n$/u);
});

test('it answers not-running when nothing listens on the pipe', async () => {
  const ctx = await setupTest();

  await expect(ctx.callStop()).rejects.toMatchObject({ code: 'not-running' });
});

test('it sends no request when the caller gives up before the supervisor proves itself', async () => {
  const ctx = await setupTest();

  const caller = new AbortController();

  const received: string[] = [];

  const slow = createServer((connection) => {
    connection.on('data', (chunk) => {
      received.push(chunk.toString());
      caller.abort();
      connection.write(`${buildPipeProof('shelf-key', chunk.toString().trimEnd())}\n`);
    });
  });

  onTestFinished(() => {
    slow.close();
  });

  slow.listen(ctx.address.pipe);

  await once(slow, 'listening');

  await expect(ctx.callStop(caller.signal)).rejects.toMatchObject({ code: 'timeout' });

  expect(received).toHaveLength(1);
});
