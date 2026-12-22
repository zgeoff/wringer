import { expect, onTestFinished, test } from 'bun:test';
import { createTestSession } from '@wringer/core/test-utils/create-test-session.ts';
import { chromium } from 'playwright-core';
import { createBrowserWringer } from '../../test-utils/create-browser-wringer.ts';
import { createShopPageServer } from '../../test-utils/create-shop-page-server.ts';
import { runGrantedInput } from './run-granted-input.ts';

async function setupTest() {
  const server = createShopPageServer();

  onTestFinished(() => server.stop());

  const wringer = createBrowserWringer(server.url, {
    adminURL: server.adminURL,
    actionTimeoutMs: 1500,
  });

  const shop = await createTestSession({ wringer });

  const run = (target: string, path: readonly string[], args: unknown = {}) =>
    shop.dispatch(wringer, path, args, { ...shop.session, target });

  return {
    posts: server.posts,
    run,
    open: async (target: string, page: string) => {
      await run(target, ['attach']);
      await run(target, ['doctor']);
      await run(target, ['browser', 'goto'], { path: `/read-only/${page}` });
    },
  };
}

test('it refuses Enter in a granted field whose form an ungranted button submits', async () => {
  const ctx = await setupTest();

  await ctx.open('prod', 'order-form');

  const result = await ctx.run('prod', ['browser', 'press'], {
    role: 'textbox',
    name: 'Search terms',
    key: 'Enter',
  });

  expect({
    exitCode: result.exitCode,
    error: result.envelope.error,
    posts: ctx.posts,
  }).toStrictEqual({
    exitCode: 3,
    error: {
      code: 'read-only',
      message:
        'The input would also act on the button "Place order", which no grant covers, so the driver stopped it there.',
      hint: 'Add { role: "button", name: "Place order" } to `readOnly.allow` in the browser config of the target, or use a target that may write.',
    },
    posts: [],
  });
});

test.each([
  {
    page: 'closed-shadow',
    reason: 'closed shadow root',
    command: 'press',
    args: { role: 'button', name: 'Search', key: 'a' },
  },
  {
    page: 'closed-shadow',
    reason: 'closed shadow root',
    command: 'click',
    args: { role: 'button', name: 'Search' },
  },
  {
    page: 'holds-frame',
    reason: 'holds a frame',
    command: 'click',
    args: { role: 'button', name: 'Search' },
  },
  {
    page: 'nested',
    reason: 'button "Place order"',
    command: 'click',
    args: { role: 'button', name: 'Search' },
  },
  {
    page: 'scrollbar',
    reason: 'scrollbar "Orders"',
    command: 'click',
    args: { role: 'button', name: 'Search' },
  },
  {
    page: 'pressed-early',
    reason: 'button "Place order"',
    command: 'click',
    args: { role: 'button', name: 'Search' },
  },
  {
    page: 'in-link',
    reason: 'link "Search"',
    command: 'click',
    args: { role: 'button', name: 'Search' },
  },
  {
    page: 'label',
    reason: 'checkbox "Gift wrap"',
    command: 'click',
    args: { role: 'button', name: 'Search' },
  },
  {
    page: 'moves-focus',
    reason: 'button "Place order"',
    command: 'press',
    args: { role: 'textbox', name: 'Search terms', key: 'Enter' },
  },
  {
    page: 'label-field',
    reason: 'takes no text itself',
    command: 'type',
    args: { role: 'textbox', name: 'Search terms', value: 'mugs' },
  },
])(
  'it refuses to $command on a granted control when it would reach another one: $page',
  async (row) => {
    const ctx = await setupTest();

    await ctx.open('prod', row.page);

    const result = await ctx.run('prod', ['browser', row.command], row.args);
    const page = await ctx.run('prod', ['browser', 'snapshot']);

    expect({
      code: result.envelope.error?.code,
      message: result.envelope.error?.message,
      posts: ctx.posts,
      page: page.envelope.data,
    }).toStrictEqual({
      code: 'read-only',
      message: expect.stringContaining(row.reason),
      posts: [],
      page: expect.objectContaining({ url: expect.stringContaining(row.page) }),
    });
  },
);

test('it refuses a click by ref that lands on an ungranted button inside the granted one', async () => {
  const ctx = await setupTest();

  await ctx.run('prod', ['attach']);
  await ctx.run('prod', ['doctor']);

  const result = await ctx.run('prod', ['action', 'click-by-ref'], {
    button: 'Search',
    path: '/read-only/nested',
  });

  expect({ message: result.envelope.error?.message, posts: ctx.posts }).toStrictEqual({
    message: expect.stringContaining('button "Place order"'),
    posts: [],
  });
});

test('it refuses an arrow key on a granted radio button that would pick an ungranted one', async () => {
  const ctx = await setupTest();

  await ctx.open('wide', 'radios');

  const result = await ctx.run('wide', ['browser', 'press'], {
    role: 'radio',
    name: 'Standard post',
    key: 'ArrowDown',
  });

  expect({ message: result.envelope.error?.message, posts: ctx.posts }).toStrictEqual({
    message: expect.stringContaining('radio "Courier"'),
    posts: [],
  });
});

test.each([
  {
    page: 'search-form',
    command: 'press',
    args: { role: 'textbox', name: 'Search terms', key: 'Enter' },
  },
  { page: 'search-form', command: 'press', args: { role: 'button', name: 'Search', key: 'Space' } },
  { page: 'search-form', command: 'click', args: { role: 'button', name: 'Search' } },
  {
    page: 'passes-focus',
    command: 'press',
    args: { role: 'button', name: 'Search', key: 'Enter' },
  },
  { page: 'closed-icon', command: 'click', args: { role: 'button', name: 'Search' } },
])('it lets a granted $command reach only granted controls: $page', async (row) => {
  const ctx = await setupTest();

  await ctx.open('prod', row.page);

  const result = await ctx.run('prod', ['browser', row.command], row.args);

  expect({ error: result.envelope.error, posts: ctx.posts }).toStrictEqual({
    error: null,
    posts: ['/api/search'],
  });
});

test('it refuses to tick a granted checkbox whose label ticks an ungranted one', async () => {
  const ctx = await setupTest();

  await ctx.open('wide', 'tick-label');

  const result = await ctx.run('wide', ['browser', 'check'], {
    role: 'checkbox',
    name: 'Turn on alerts',
  });

  expect({ message: result.envelope.error?.message, posts: ctx.posts }).toStrictEqual({
    message: expect.stringContaining('checkbox "Gift wrap"'),
    posts: [],
  });
});

test('it sets no value on a slider that no grant names any more', async () => {
  const browser = await chromium.launch();

  onTestFinished(() => browser.close());

  const page = await browser.newPage();

  await page.setContent('<input type="range" aria-label="Orders" value="1">');

  const slider = page.locator('input');
  const guard = { origins: ['null'], grants: [{ role: 'slider', name: 'Volume' }] };

  const [outcome] = await Promise.allSettled([
    runGrantedInput(page, slider, guard, (target) => target.fill('9')),
  ]);

  const value = await slider.inputValue();

  expect({ outcome, value }).toStrictEqual({
    outcome: {
      status: 'rejected',
      reason: expect.objectContaining({ message: expect.stringContaining('slider "Orders"') }),
    },
    value: '1',
  });
});

test.each([
  { page: 'bare-form', form: 'form "New order"' },
  { page: 'plain-button-form', form: 'form that submits to /orders' },
  { page: 'shadow-form', form: 'form "order"' },
  { page: 'broken-action', form: 'form that submits to http://[' },
])(
  'it refuses Enter in a granted field that submits its form with no button: $page',
  async (row) => {
    const ctx = await setupTest();

    await ctx.open('prod', row.page);

    const result = await ctx.run('prod', ['browser', 'press'], {
      role: 'textbox',
      name: 'Search terms',
      key: 'Enter',
    });

    expect({ error: result.envelope.error, posts: ctx.posts }).toStrictEqual({
      error: {
        code: 'read-only',
        message: `Enter would submit the ${row.form} with no button that a grant could name, so the driver stopped the submit.`,
        hint: 'Give the form a submit button and grant that button in `readOnly.allow`, or use a target that may write.',
      },
      posts: [],
    });
  },
);

test.each([{ page: 'script-form' }, { page: 'key-form' }])(
  'it lets a granted button submit its form from a script: $page',
  async (row) => {
    const ctx = await setupTest();

    await ctx.open('prod', row.page);

    const result = await ctx.run('prod', ['browser', 'press'], {
      role: 'button',
      name: 'Search',
      key: 'Enter',
    });

    expect({ error: result.envelope.error, posts: ctx.posts }).toStrictEqual({
      error: null,
      posts: ['/api/search'],
    });
  },
);

test('it refuses an input it stopped when the page goes elsewhere right after', async () => {
  const browser = await chromium.launch();

  onTestFinished(() => browser.close());

  const page = await browser.newPage();

  await page.setContent(
    '<script>console.debug = () => {};</script><form><input aria-label="Search terms"></form>',
  );

  const field = page.locator('input');
  const guard = { origins: ['null'], grants: [{ role: 'textbox', name: 'Search terms' }] };

  const [outcome] = await Promise.allSettled([
    runGrantedInput(page, field, guard, async (target) => {
      await target.press('Enter');
      await page.goto('data:text/html,Elsewhere');
    }),
  ]);

  expect(outcome).toStrictEqual({
    status: 'rejected',
    reason: expect.objectContaining({
      code: 'read-only',
      message: expect.stringContaining('went elsewhere'),
    }),
  });
});
