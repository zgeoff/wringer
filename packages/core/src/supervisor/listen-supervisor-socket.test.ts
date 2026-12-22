import { expect, mock, onTestFinished, test } from 'bun:test';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { createTempDir } from '@zgeoff/testing/fs';
import type { SupervisorRequestHandler } from './answer-supervisor-connection.ts';
import { callSupervisor } from './call-supervisor.ts';
import { listenSupervisorSocket } from './listen-supervisor-socket.ts';

function setupTest() {
  const stack = new AsyncDisposableStack();

  onTestFinished(() => stack.disposeAsync());

  const directory = createTempDir('supervisor-socket').path;

  stack.defer(() => rm(directory, { recursive: true, force: true }));

  const socket = join(directory, 'run.sock');
  const transportErrors: unknown[] = [];
  const unfinished: string[] = [];

  return {
    listen: async (
      answerRequest: SupervisorRequestHandler,
      onUnfinished = (labels: readonly string[]): void => {
        unfinished.push(...labels);
      },
    ) => {
      const server = await listenSupervisorSocket({
        path: socket,
        answerRequest,
        onTransportError: (error) => {
          transportErrors.push(error);
        },
        onUnfinished,
      });

      stack.defer(async () => {
        await server.close(1000);
      });

      return server;
    },
    unfinished,
    call: (method: string, signal: AbortSignal) =>
      callSupervisor(
        { socket, request: { service: 'shelf', method, args: null }, signal },
        { cancelWaitMs: 100 },
      ),
  };
}

test('it reports an answer still running at the close deadline', async () => {
  const ctx = setupTest();
  const started = Promise.withResolvers<undefined>();
  const answer = Promise.withResolvers<null>();

  const server = await ctx.listen(() => {
    started.resolve(undefined);

    return answer.promise;
  });

  const calling = Promise.allSettled([ctx.call('restock', AbortSignal.timeout(5000))]);

  await started.promise;

  await server.close(20);

  await calling;

  expect(ctx.unfinished).toStrictEqual(['answer a supervisor connection']);
});

test('it closes each connection when the report of an unfinished answer fails', async () => {
  const ctx = setupTest();
  const started = Promise.withResolvers<undefined>();
  const answer = Promise.withResolvers<null>();

  const server = await ctx.listen(
    () => {
      started.resolve(undefined);

      return answer.promise;
    },
    mock<(labels: readonly string[]) => void>().mockImplementationOnce(() => {
      throw new Error('the run log is full');
    }),
  );

  const calling = Promise.allSettled([ctx.call('restock', new AbortController().signal)]);

  await started.promise;

  await expect(server.close(20)).rejects.toThrow('the run log is full');

  const calls = await calling;

  expect(calls).toMatchObject([{ status: 'rejected' }]);
});

test('it answers a request with the result of its handler', async () => {
  const ctx = setupTest();

  await ctx.listen((request) => Promise.resolve({ method: request.method }));

  const answer = await ctx.call('count', AbortSignal.timeout(5000));

  expect(answer).toStrictEqual({ method: 'count' });
});

test('it aborts the handler signal when the caller stops waiting', async () => {
  const ctx = setupTest();
  const started = Promise.withResolvers<undefined>();
  const aborted = Promise.withResolvers<boolean>();

  await ctx.listen(async (_request, signal) => {
    signal.addEventListener('abort', () => {
      aborted.resolve(true);
    });

    started.resolve(undefined);

    await aborted.promise;

    return null;
  });

  const controller = new AbortController();

  const calling = ctx.call('restock', controller.signal);

  await started.promise;

  controller.abort();

  const [settled, handlerAborted] = await Promise.all([
    Promise.allSettled([calling]),
    aborted.promise,
  ]);

  expect({ status: settled[0].status, handlerAborted }).toStrictEqual({
    status: 'rejected',
    handlerAborted: true,
  });
});
