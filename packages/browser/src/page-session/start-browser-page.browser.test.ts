import { expect, onTestFinished, test } from 'bun:test';
import { waitFor } from '@zgeoff/testing';
import { chromium } from 'playwright-core';
import type { Browser } from 'playwright-core';
import invariant from 'tiny-invariant';
import { createBrokenPageBrowser } from '../test-utils/create-broken-page-browser.ts';
import { createContextRefusingBrowser } from '../test-utils/create-context-refusing-browser.ts';
import { createGatedContextBrowser } from '../test-utils/create-gated-context-browser.ts';
import { createShopPageServer } from '../test-utils/create-shop-page-server.ts';
import { createSlowClosingBrowser } from '../test-utils/create-slow-closing-browser.ts';
import { startBrowserPage } from './start-browser-page.ts';

function setupTest() {
  const server = createShopPageServer();

  onTestFinished(() => server.stop());

  const reported: string[] = [];

  const reportError = (message: string): void => {
    reported.push(message);
  };

  return {
    url: server.url,
    posts: server.posts,
    reported,
    revealRestock: server.revealRestock,
    stopServer: server.stop,
    startPage: async (actionTimeoutMs = 5000) => {
      const service = await startBrowserPage({
        launchBrowser: () => chromium.launch({ headless: true }),
        actionTimeoutMs,
        reportError,
      });

      onTestFinished(() => service.stop());

      return service;
    },
    startPageOn: (browser: Browser) =>
      startBrowserPage({
        launchBrowser: () => Promise.resolve(browser),
        actionTimeoutMs: 5000,
        reportError,
      }),
  };
}

test('it fails its start and leaves the browser closed when the run context cannot open', async () => {
  const ctx = setupTest();

  const launched = await createContextRefusingBrowser();

  onTestFinished(() => launched.browser.close());

  const [started] = await Promise.allSettled([ctx.startPageOn(launched.refusing)]);

  expect({ status: started.status, connected: launched.browser.isConnected() }).toStrictEqual({
    status: 'rejected',
    connected: false,
  });
});

test('it closes a browser that no command used at its stop', async () => {
  const ctx = setupTest();

  const service = await ctx.startPage();

  await service.stop();

  await expect(
    service.methods['status']?.(null, new AbortController().signal),
  ).resolves.toStrictEqual({
    connected: false,
  });
});

test('it answers a command after a stopped command and a closed browser with an environment error', async () => {
  const ctx = setupTest();

  const service = await ctx.startPage();

  const stopped = new AbortController();

  const snapshot = service.methods['snapshot']?.(null, stopped.signal);

  stopped.abort();

  await snapshot?.catch(() => null);
  await service.stop();

  await expect(
    service.methods['snapshot']?.(null, new AbortController().signal),
  ).rejects.toMatchObject({
    code: 'environment',
  });
});

test('it refuses an action whose deadline passed before the browser started it', async () => {
  const ctx = setupTest();

  const service = await ctx.startPage();

  await expect(service.methods['snapshot']?.(null, AbortSignal.abort())).rejects.toMatchObject({
    code: 'timeout',
  });
});

test('it answers an element that never appears within the action timeout with a timeout error and the snapshot hint', async () => {
  const ctx = setupTest();

  const service = await ctx.startPage(300);

  await service.methods['goto']?.({ url: ctx.url }, new AbortController().signal);

  const click = service.methods['click']?.(
    { role: 'button', name: 'Gift wrap' },
    AbortSignal.timeout(5000),
  );

  await expect(click).rejects.toMatchObject({
    code: 'timeout',
    hint: 'Run `browser snapshot` to see the page as it is now.',
  });
});

test('it answers a command after the browser closed with an environment error', async () => {
  const ctx = setupTest();

  const service = await ctx.startPage();

  await service.stop();

  await expect(
    service.methods['snapshot']?.(null, new AbortController().signal),
  ).rejects.toMatchObject({
    code: 'environment',
  });
});

test('it runs a command queued behind a timed-out click on the reopened page', async () => {
  const ctx = setupTest();

  const service = await ctx.startPage();

  await service.methods['goto']?.({ url: ctx.url }, new AbortController().signal);

  const late = service.methods['click']?.(
    { role: 'button', name: 'Restock' },
    AbortSignal.timeout(300),
  );

  const queued = service.methods['click']?.(
    { role: 'button', name: 'Restock' },
    AbortSignal.timeout(5000),
  );

  await late?.catch(() => null);

  ctx.revealRestock();

  const [clicked] = await Promise.allSettled([queued]);

  expect({ status: clicked.status, posts: ctx.posts }).toStrictEqual({
    status: 'fulfilled',
    posts: ['/api/restock'],
  });
});

test('it fails a cancelled command only once its page has closed', async () => {
  const ctx = setupTest();

  const launched = await createSlowClosingBrowser(200);

  onTestFinished(() => launched.browser.close());

  const service = await ctx.startPageOn(launched.slow);

  await service.methods['goto']?.({ url: ctx.url }, new AbortController().signal);

  const [clicked] = await Promise.allSettled([
    service.methods['click']?.({ role: 'button', name: 'Restock' }, AbortSignal.timeout(300)),
  ]);

  expect({ clicked, staleClosed: launched.pages[0]?.isClosed() }).toStrictEqual({
    clicked: { status: 'rejected', reason: expect.objectContaining({ code: 'timeout' }) },
    staleClosed: true,
  });
});

test('it fails a cancelled command, and the commands after it, when its page does not close in time', async () => {
  const ctx = setupTest();

  const launched = await createSlowClosingBrowser(3000);

  onTestFinished(() => launched.browser.close());

  const service = await ctx.startPageOn(launched.slow);

  await service.methods['goto']?.({ url: ctx.url }, new AbortController().signal);

  const [clicked, queued] = await Promise.allSettled([
    service.methods['click']?.({ role: 'button', name: 'Restock' }, AbortSignal.timeout(300)),
    service.methods['snapshot']?.(null, new AbortController().signal),
  ]);

  const [later] = await Promise.allSettled([
    service.methods['snapshot']?.(null, new AbortController().signal),
  ]);

  const closeFailure = {
    status: 'rejected' as const,
    reason: expect.objectContaining({
      code: 'environment',
      message: expect.stringContaining('did not close the page of a cancelled command within'),
    }),
  };

  expect({ clicked, queued, later }).toStrictEqual({
    clicked: closeFailure,
    queued: closeFailure,
    later: closeFailure,
  });
});

test.each([
  {
    name: 'its page fails to close',
    breaks: 'close' as const,
    message: 'The browser could not close the page of a cancelled command',
  },
  {
    name: 'no replacement page opens',
    breaks: 'reopen' as const,
    message: 'The browser could not open a new page',
  },
])(
  'it fails the commands queued behind a cancelled command, and those after it, when $name',
  async (row) => {
    const ctx = setupTest();

    const launched = await createBrokenPageBrowser(row.breaks);

    onTestFinished(() => launched.browser.close());

    const service = await ctx.startPageOn(launched.broken);

    await service.methods['goto']?.({ url: ctx.url }, new AbortController().signal);

    const [, queued] = await Promise.allSettled([
      service.methods['click']?.({ role: 'button', name: 'Restock' }, AbortSignal.timeout(300)),
      service.methods['snapshot']?.(null, new AbortController().signal),
    ]);

    const [later] = await Promise.allSettled([
      service.methods['snapshot']?.(null, new AbortController().signal),
    ]);

    const failure = {
      status: 'rejected' as const,
      reason: expect.objectContaining({
        code: 'environment',
        message: expect.stringContaining(row.message),
      }),
    };

    expect({ queued, later }).toStrictEqual({ queued: failure, later: failure });
  },
);

test('it reports a failed reload of the replacement page and keeps the page for the next command', async () => {
  const ctx = setupTest();

  const service = await ctx.startPage();

  await service.methods['goto']?.({ url: ctx.url }, new AbortController().signal);
  await ctx.stopServer();

  await service.methods['click']?.(
    { role: 'button', name: 'Restock' },
    AbortSignal.timeout(300),
  )?.catch(() => null);

  const tabs = await service.methods['tabs']?.(null, AbortSignal.timeout(5000));

  expect({ reported: ctx.reported, tabs }).toStrictEqual({
    reported: [expect.stringContaining(`The replacement page could not reload ${ctx.url}: `)],
    tabs: {
      tabs: [{ index: 0, url: expect.any(String), title: expect.any(String), active: true }],
    },
  });
});

test('it keeps the cookies of a page that a timed-out command replaced', async () => {
  const ctx = setupTest();

  const service = await ctx.startPage();

  await service.methods['goto']?.(
    { url: new URL('/basket/fill', ctx.url).href },
    new AbortController().signal,
  );

  await service.methods['click']?.(
    { role: 'button', name: 'Restock' },
    AbortSignal.timeout(300),
  )?.catch(() => null);

  const basket = await service.methods['goto']?.(
    { url: new URL('/basket', ctx.url).href },
    AbortSignal.timeout(5000),
  );

  expect(basket).toStrictEqual({ url: new URL('/basket', ctx.url).href, title: 'Basket: mugs' });
});

test('it refuses a queued command whose deadline passed while it waited, before it starts', async () => {
  const ctx = setupTest();

  const service = await ctx.startPage();

  await service.methods['goto']?.({ url: ctx.url }, new AbortController().signal);

  const click = service.methods['click']?.(
    { role: 'button', name: 'Restock' },
    AbortSignal.timeout(300),
  );

  const order = service.methods['click']?.(
    { role: 'button', name: 'Place order' },
    AbortSignal.timeout(100),
  );

  const [, ordered] = await Promise.allSettled([click, order]);

  expect({ ordered, posts: ctx.posts }).toStrictEqual({
    ordered: { status: 'rejected', reason: expect.objectContaining({ code: 'timeout' }) },
    posts: [],
  });
});

test('it keeps the old tabs when a reset is cancelled before its new context opens', async () => {
  const ctx = setupTest();

  const launched = await createGatedContextBrowser();

  onTestFinished(() => launched.browser.close());

  const service = await ctx.startPageOn(launched.gated);

  onTestFinished(() => service.stop());

  await service.methods['goto']?.({ url: ctx.url }, new AbortController().signal);

  const [oldPage] = launched.listContexts()[0]?.pages() ?? [];

  const cancelled = new AbortController();

  const reset = service.methods['reset']?.(null, cancelled.signal);

  // The cancel lands once the queue has started the reset, which waits on its new context.
  await waitFor(() => {
    invariant(
      launched.readClosed().length === 2,
      'The reset has not asked for its new context yet.',
    );

    return true;
  });

  cancelled.abort();

  const [answered] = await Promise.allSettled([reset]);

  launched.release();

  // The abandoned reset closes the context it opened once it sees the cancel.
  await waitFor(() => {
    invariant(launched.readClosed()[1] === true, 'The reset has not closed its new context yet.');

    return true;
  });

  const active = await service.methods['activeURL']?.(null, new AbortController().signal);

  expect({ status: answered.status, active, oldPageClosed: oldPage?.isClosed() }).toStrictEqual({
    status: 'rejected',
    active: { url: ctx.url },
    oldPageClosed: false,
  });
});

test('it answers a reset that a cancel overtakes after the move to the new tab, with the new tab', async () => {
  const ctx = setupTest();

  const launched = await createGatedContextBrowser();

  onTestFinished(() => launched.browser.close());

  launched.release();

  const service = await ctx.startPageOn(launched.gated);

  onTestFinished(() => service.stop());

  await service.methods['goto']?.({ url: ctx.url }, new AbortController().signal);

  const cancelled = new AbortController();

  // The cancel lands as the reset starts to close the old context, after its move to the new tab.
  launched.setCloseHook((index) => {
    if (index === 0) {
      cancelled.abort();
    }
  });

  const [answered] = await Promise.allSettled([service.methods['reset']?.(null, cancelled.signal)]);
  const active = await service.methods['activeURL']?.(null, new AbortController().signal);

  expect({ answered, active }).toStrictEqual({
    answered: { status: 'fulfilled', value: { url: 'about:blank', title: '' } },
    active: { url: 'about:blank' },
  });
});

test('it closes the old context before a reset answers, and lists none of its tabs', async () => {
  const ctx = setupTest();

  const launched = await createGatedContextBrowser();

  onTestFinished(() => launched.browser.close());

  launched.release();

  const service = await ctx.startPageOn(launched.gated);

  onTestFinished(() => service.stop());

  await service.methods['goto']?.({ url: ctx.url }, new AbortController().signal);

  const closeStarted = Promise.withResolvers<undefined>();
  const holdClose = Promise.withResolvers<undefined>();

  launched.setCloseHook(async (index) => {
    if (index === 0) {
      closeStarted.resolve(undefined);

      await holdClose.promise;
    }
  });

  const answered = (async () => {
    await service.methods['reset']?.(null, new AbortController().signal);

    return true;
  })();

  await closeStarted.promise;

  const [old] = launched.listContexts();

  invariant(old, 'The browser opened no context.');

  // A tab that the old context opens while it closes, such as a popup.
  await old.newPage();

  const answeredBeforeClose = await Promise.race([answered, Promise.resolve(false)]);

  // The tabs command queues behind the reset, so it lists the tabs as the reset left them.
  const listing = service.methods['tabs']?.(null, new AbortController().signal);

  holdClose.resolve(undefined);

  await answered;

  expect({ answeredBeforeClose, tabs: await listing }).toStrictEqual({
    answeredBeforeClose: false,
    tabs: { tabs: [{ index: 0, url: 'about:blank', title: '', active: true }] },
  });
});
