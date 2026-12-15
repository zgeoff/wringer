import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { envelopeSchema } from '@wringer/core';

function setupTest() {
  // Commands such as `lint` read the repo's own files, so the script runs from the repo root, as CI
  // would call it.
  const root = join(import.meta.dir, '..', '..', '..');

  return {
    runVerify: async (...args: readonly string[]) => {
      const child = Bun.spawn(
        [process.execPath, join(import.meta.dir, 'verify-shop.ts'), ...args, '--json'],
        { cwd: root, stdout: 'pipe', stderr: 'pipe' },
      );

      const [exitCode, stdout, stderr] = await Promise.all([
        child.exited,
        new Response(child.stdout).text(),
        new Response(child.stderr).text(),
      ]);

      return { exitCode, data: envelopeSchema.parse(JSON.parse(stdout)).data, stderr };
    },
    readHelp: async (...args: readonly string[]) => {
      const child = Bun.spawn(
        [process.execPath, join(import.meta.dir, 'verify-shop.ts'), ...args, '--help'],
        { cwd: root, stdout: 'pipe', stderr: 'pipe' },
      );

      const [exitCode, stdout] = await Promise.all([
        child.exited,
        new Response(child.stdout).text(),
      ]);

      return { exitCode, stdout };
    },
  };
}

test('it prints the help of the shop CLI, with each command of the registry', async () => {
  const ctx = setupTest();

  const result = await ctx.readHelp();

  expect({ exitCode: result.exitCode, stdout: result.stdout }).toStrictEqual({
    exitCode: 0,
    stdout: expect.stringMatching(
      /^USAGE:\n {2}shop \[COMMANDS\] \[OPTIONS\]\n[\s\S]*\n {2}orders \[OPTIONS\]/u,
    ),
  });
});

test('it prints the flags of a shop command in its help', async () => {
  const ctx = setupTest();

  const result = await ctx.readHelp('browser', 'click');

  expect({ exitCode: result.exitCode, stdout: result.stdout }).toStrictEqual({
    exitCode: 0,
    stdout: expect.stringContaining('--role <role>'),
  });
});

test('it passes lint over the shop verify skill, its feature files and its features file', async () => {
  const ctx = setupTest();

  const result = await ctx.runVerify('lint');

  expect(result).toStrictEqual({
    exitCode: 0,
    data: { skill: 'packages/shop-example/verify-shop/SKILL.md', failures: [], warnings: [] },
    stderr: '',
  });
});

test('#features --markdown lists the shop features and the features file, grouped by area', async () => {
  const ctx = setupTest();

  const result = await ctx.runVerify('features', '--markdown');

  expect(result).toStrictEqual({
    exitCode: 0,
    data: {
      features: [
        {
          name: 'place-order',
          summary: 'Place an order from the shop page',
          area: 'Ordering',
          file: 'references/feature-place-order.md',
        },
        {
          name: 'order-failure',
          summary: 'Show on the page that an order failed',
          area: 'Ordering',
          file: 'references/feature-order-failure.md',
        },
        {
          name: 'list-orders',
          summary: 'List the placed orders through the orders API',
          area: 'Orders API',
          file: 'references/feature-list-orders.md',
        },
        {
          name: 'order-log',
          summary: 'Log one line for each order placed',
          area: 'Order log',
          file: 'references/feature-order-log.md',
        },
        {
          name: 'orders-screen',
          summary: 'List the orders on the terminal screen, and read them again on a key press',
          area: 'Other clients',
          file: 'references/feature-orders-screen.md',
        },
        {
          name: 'order-tools',
          summary: 'List and place orders through the tools of the MCP server',
          area: 'Other clients',
          file: 'references/feature-order-tools.md',
        },
      ],
      markdown: [
        '# Features',
        '',
        '## Ordering',
        '',
        '- [place-order](feature-place-order.md): Place an order from the shop page',
        '- [order-failure](feature-order-failure.md): Show on the page that an order failed',
        '',
        '## Orders API',
        '',
        '- [list-orders](feature-list-orders.md): List the placed orders through the orders API',
        '',
        '## Order log',
        '',
        '- [order-log](feature-order-log.md): Log one line for each order placed',
        '',
        '## Other clients',
        '',
        '- [orders-screen](feature-orders-screen.md): List the orders on the terminal screen, and read them again on a key press',
        '- [order-tools](feature-order-tools.md): List and place orders through the tools of the MCP server',
      ].join('\n'),
    },
    stderr: '',
  });
});

test('#features omits the features file without --markdown', async () => {
  const ctx = setupTest();

  const result = await ctx.runVerify('features');

  expect(result.data).not.toHaveProperty('markdown');
});
