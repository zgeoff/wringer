import { expect, onTestFinished, test } from 'bun:test';
import { createGatedContextBrowser } from './create-gated-context-browser.ts';

async function setupTest() {
  const launched = await createGatedContextBrowser();

  onTestFinished(() => launched.browser.close());

  return launched;
}

test('it opens the second context only once released, and records which contexts closed', async () => {
  const ctx = await setupTest();
  const first = await ctx.gated.newContext();

  const second = ctx.gated.newContext();

  const [beforeRelease] = await Promise.race([
    second.then(() => ['opened']),
    Promise.resolve(['waiting']),
  ]);

  ctx.release();

  const opened = await second;

  await opened.close();

  expect({
    beforeRelease,
    closed: ctx.readClosed(),
    firstOpen: first.pages().length,
  }).toStrictEqual({
    beforeRelease: 'waiting',
    closed: [false, true],
    firstOpen: 0,
  });
});

test('it holds a context close until the close hook settles, and lists the contexts it opened', async () => {
  const ctx = await setupTest();

  const hold = Promise.withResolvers<undefined>();
  const hooked: number[] = [];

  ctx.release();

  ctx.setCloseHook(async (index) => {
    hooked.push(index);

    await hold.promise;
  });

  const context = await ctx.gated.newContext();

  const closing = context.close();

  await Promise.resolve();

  const closedWhileHeld = ctx.readClosed();

  hold.resolve(undefined);

  await closing;

  expect({
    hooked,
    closedWhileHeld,
    closed: ctx.readClosed(),
    listed: ctx.listContexts().length,
  }).toStrictEqual({ hooked: [0], closedWhileHeld: [false], closed: [true], listed: 1 });
});
