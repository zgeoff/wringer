import { expect, onTestFinished, test } from 'bun:test';
import { once } from 'node:events';
import { rm } from 'node:fs/promises';
import { createConnection, createServer } from 'node:net';
import type { Socket } from 'node:net';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { createTempDir } from '@zgeoff/testing/fs';
import { answerSupervisorConnection } from './answer-supervisor-connection.ts';
import { buildPipeProof } from './build-pipe-proof.ts';

// The stack closes both ends of the socket and the listener before it removes their folder.
async function setupTest() {
  const stack = new AsyncDisposableStack();

  onTestFinished(() => stack.disposeAsync());

  const directory = createTempDir('answer-supervisor-connection').path;

  stack.defer(() => rm(directory, { recursive: true, force: true }));

  const path = join(directory, 'supervisor.sock');
  const accepted = Promise.withResolvers<Socket>();

  const server = createServer((connection) => {
    accepted.resolve(connection);
  });

  server.listen(path);

  stack.defer(() => {
    server.close();
  });

  await once(server, 'listening');

  const client = createConnection(path);

  stack.defer(() => {
    client.destroy();
  });

  const connection = await accepted.promise;

  stack.defer(() => {
    connection.destroy();
  });

  const reports: unknown[] = [];

  const closing = new AbortController();

  const received = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();

  return {
    reports,
    client,
    connection,
    received: received.promise,
    release: release.resolve,
    close: () => {
      closing.abort();
    },
    answerOnPipe: (pipeKey: string) =>
      answerSupervisorConnection(
        connection,
        {
          pipeKey,
          answerRequest: (request) => Promise.resolve({ method: request.method }),
          onTransportError: (error) => {
            reports.push(error);
          },
        },
        closing.signal,
      ),
    answerHeld: () =>
      answerSupervisorConnection(
        connection,
        {
          pipeKey: null,
          answerRequest: async () => {
            received.resolve();

            await release.promise;

            return { notes: 2 };
          },
          onTransportError: (error) => {
            reports.push(error);
          },
        },
        closing.signal,
      ),
    answer: () =>
      answerSupervisorConnection(
        connection,
        {
          pipeKey: null,
          answerRequest: () => Promise.resolve({ notes: 2 }),
          onTransportError: (error) => {
            reports.push(error);
          },
        },
        closing.signal,
      ),
  };
}

test('it ends a connection that sent no request once the socket closes', async () => {
  const ctx = await setupTest();

  const answering = ctx.answer();

  ctx.close();

  await answering;

  expect(ctx.connection.destroyed).toBeTrue();
});

test('it reports a connection that fails before its request, once, and settles', async () => {
  const ctx = await setupTest();

  const answering = ctx.answer();

  const reset = new Error('read ECONNRESET');

  ctx.connection.destroy(reset);

  await answering;

  expect(ctx.reports).toStrictEqual([reset]);
});

test('it reports a connection that fails after its answer, once, and throws nothing', async () => {
  const ctx = await setupTest();

  const answering = ctx.answer();

  ctx.client.write('{"service":"shelf","method":"count","args":null}\n');

  await answering;

  const broken = new Error('write EPIPE');

  const closed = once(ctx.connection, 'close');

  ctx.connection.destroy(broken);

  // `once` rejects with the error the connection emits before it closes.
  await Promise.allSettled([closed]);

  expect(ctx.reports).toStrictEqual([broken]);
});

test('it reports nothing when the caller sends a request and closes before the answer', async () => {
  const ctx = await setupTest();

  const answering = ctx.answerHeld();

  ctx.client.write('{"service":"shelf","method":"count","args":null}\n');

  await ctx.received;

  const closed = once(ctx.connection, 'close');

  ctx.client.destroy();

  await closed;

  ctx.release();

  await answering;

  expect(ctx.reports).toStrictEqual([]);
});

test('it answers the challenge on a pipe before it takes the request', async () => {
  const ctx = await setupTest();

  const lines = createInterface({ input: ctx.client });
  const reader = lines[Symbol.asyncIterator]();
  const answering = ctx.answerOnPipe('shelf-key');

  ctx.client.write('a challenge\n');

  const proof = await reader.next();

  ctx.client.write(`${JSON.stringify({ service: 'shelf', method: 'count', args: null })}\n`);

  const answer = await reader.next();

  ctx.client.end();

  await answering;

  expect([proof.value, answer.value]).toStrictEqual([
    buildPipeProof('shelf-key', 'a challenge'),
    '{"ok":true,"result":{"method":"count"}}',
  ]);
});
