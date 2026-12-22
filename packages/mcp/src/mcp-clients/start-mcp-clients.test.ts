import { expect, jest, onTestFinished, test } from 'bun:test';
import { createFixtureHTTPServer } from '../test-utils/create-fixture-http-server.ts';
import { startMCPClients } from './start-mcp-clients.ts';

async function setupTest() {
  const called = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();

  const server = await createFixtureHTTPServer({
    auth: { kind: 'none' },
    hold: () => {
      called.resolve();

      return release.promise;
    },
  });

  onTestFinished(() => server.stop());

  const clients = startMCPClients({
    config: { servers: { shop: { transport: 'http', url: `${server.url}/mcp`, readTools: [] } } },
    env: {},
    root: import.meta.dir,
  });

  onTestFinished(() => clients.stop());

  return { clients, called: called.promise, release: release.resolve };
}

test('it waits for a tool that answers after more than a minute', async () => {
  const ctx = await setupTest();

  jest.useFakeTimers();

  onTestFinished(() => {
    jest.useRealTimers();
  });

  const call = ctx.clients.methods['call']?.(
    { server: 'shop', tool: 'hold', args: {} },
    new AbortController().signal,
  );

  await ctx.called;

  jest.advanceTimersByTime(10 * 60_000);
  ctx.release();

  await expect(call).resolves.toStrictEqual({
    server: 'shop',
    tool: 'hold',
    isError: false,
    content: [{ type: 'text', text: 'released' }],
    structuredContent: null,
    secrets: [],
  });
});

test('it ends a call with a timeout once the signal aborts', async () => {
  const ctx = await setupTest();

  const caller = new AbortController();

  const call = ctx.clients.methods['call']?.(
    { server: 'shop', tool: 'hold', args: {} },
    caller.signal,
  );

  await ctx.called;

  caller.abort();

  await expect(call).rejects.toMatchObject({ code: 'timeout' });
});
