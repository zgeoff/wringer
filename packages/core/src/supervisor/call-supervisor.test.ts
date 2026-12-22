import { expect, mock, onTestFinished, test } from 'bun:test';
import { once } from 'node:events';
import { join } from 'node:path';
import { createTempDir } from '@zgeoff/testing/fs';
import type { SupervisorRequestHandler } from './answer-supervisor-connection.ts';
import { callSupervisor } from './call-supervisor.ts';
import { listenSupervisorSocket } from './listen-supervisor-socket.ts';

async function setupTest() {
  const directory = createTempDir('call-supervisor').path;
  const socket = join(directory, 'supervisor.sock');
  const handle = mock<SupervisorRequestHandler>(() => Promise.resolve({ notes: 2 }));

  const server = await listenSupervisorSocket({
    path: socket,
    answerRequest: handle,
    onTransportError: (error) => {
      throw error;
    },
    onUnfinished: () => {},
  });

  // A test holds its handler until after this close, so the close waits for no answer.
  onTestFinished(() => server.close(0));

  return { socket, handle };
}

test('it returns the result the supervisor answers', async () => {
  const ctx = await setupTest();

  const result = await callSupervisor({
    socket: ctx.socket,
    request: { service: 'store', method: 'count', args: {} },
    signal: new AbortController().signal,
  });

  expect(result).toStrictEqual({ notes: 2 });
});

test.each([
  ['line', '\u{2028}'],
  ['paragraph', '\u{2029}'],
])('it carries a %s separator in the arguments and in the answer', async (_name, separator) => {
  const ctx = await setupTest();

  const text = `mugs${separator}bowls`;

  ctx.handle.mockImplementation((request) => Promise.resolve({ echoed: request.args }));

  const result = await callSupervisor({
    socket: ctx.socket,
    request: { service: 'store', method: 'echo', args: { text } },
    signal: AbortSignal.timeout(5000),
  });

  expect(result).toStrictEqual({ echoed: { text } });
  expect(ctx.handle.mock.calls).toHaveLength(1);
});

test('it answers a result JSON cannot hold with an internal error', async () => {
  const ctx = await setupTest();

  ctx.handle.mockImplementationOnce(() => Promise.resolve({ notes: 2n }));

  const calling = callSupervisor({
    socket: ctx.socket,
    request: { service: 'store', method: 'count', args: {} },
    signal: AbortSignal.timeout(5000),
  });

  await expect(calling).rejects.toMatchObject({ code: 'internal' });
});

test("it returns the supervisor's answer to a call whose signal aborts while the supervisor works", async () => {
  const ctx = await setupTest();

  const caller = new AbortController();

  ctx.handle.mockImplementationOnce(async () => {
    caller.abort();

    await once(AbortSignal.timeout(100), 'abort');

    return { notes: 3 };
  });

  const result = await callSupervisor({
    socket: ctx.socket,
    request: { service: 'store', method: 'count', args: {} },
    signal: caller.signal,
  });

  expect(result).toStrictEqual({ notes: 3 });
});

test('it times out a call whose supervisor does not answer within the wait after the abort', async () => {
  const ctx = await setupTest();

  const caller = new AbortController();

  const held = Promise.withResolvers<unknown>();

  onTestFinished(() => {
    held.resolve(null);
  });

  ctx.handle.mockImplementationOnce(() => {
    caller.abort();

    return held.promise;
  });

  const calling = callSupervisor(
    {
      socket: ctx.socket,
      request: { service: 'store', method: 'count', args: {} },
      signal: caller.signal,
    },
    { cancelWaitMs: 100 },
  );

  await expect(calling).rejects.toMatchObject({ code: 'timeout' });
});

test('it fails a service call with a deadline whose cancel the supervisor never confirms with an environment error', async () => {
  const ctx = await setupTest();

  const caller = new AbortController();

  const held = Promise.withResolvers<unknown>();

  onTestFinished(() => {
    held.resolve(null);
  });

  ctx.handle.mockImplementationOnce(() => {
    caller.abort();

    return held.promise;
  });

  const calling = callSupervisor(
    {
      socket: ctx.socket,
      request: { service: 'store', method: 'count', args: {}, deadlineAt: Date.now() },
      signal: caller.signal,
    },
    { cancelWaitMs: 100 },
  );

  await expect(calling).rejects.toMatchObject({ code: 'environment' });
});

test('it refuses a call whose signal aborted before the call, and sends no request', async () => {
  const ctx = await setupTest();

  const failure = await callSupervisor({
    socket: ctx.socket,
    request: { service: 'store', method: 'count', args: {} },
    signal: AbortSignal.abort(),
  }).catch((error: unknown) => error);

  expect({ failure, requests: ctx.handle.mock.calls.length }).toStrictEqual({
    failure: expect.objectContaining({ code: 'timeout' }),
    requests: 0,
  });
});
