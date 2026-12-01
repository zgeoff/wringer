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
