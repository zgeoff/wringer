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
  };
}

test('it passes lint over the shop verify skill and its feature map', async () => {
  const ctx = setupTest();

  const result = await ctx.runVerify('lint');

  expect(result).toStrictEqual({
    exitCode: 0,
    data: { skill: 'packages/shop-example/verify-shop/SKILL.md', commands: 21, failures: [] },
    stderr: '',
  });
});

test('#features --markdown lists the shop features, the ignore list and the features file', async () => {
  const ctx = setupTest();

  const result = await ctx.runVerify('features', '--markdown');

  expect(result).toStrictEqual({
    exitCode: 0,
    data: {
      features: [
        {
          name: 'place-order',
          summary: 'Place an order from the shop page',
          entries: [],
          extra: [],
          paths: [
            'packages/shop-example/src/shop-page.html',
            'packages/shop-example/src/shop-page.ts',
          ],
          reached: 0,
          file: 'references/feature-place-order.md',
        },
        {
          name: 'order-failure',
          summary: 'Show on the page that an order failed',
          entries: [],
          extra: [],
          paths: ['packages/shop-example/src/shop-page.ts'],
          reached: 0,
          file: 'references/feature-order-failure.md',
        },
        {
          name: 'list-orders',
          summary: 'List the placed orders through the orders API',
          entries: [],
          extra: [],
          paths: [
            'packages/shop-example/src/shop-app.ts',
            'packages/shop-example/src/shop-contract.ts',
          ],
          reached: 0,
          file: 'references/feature-list-orders.md',
        },
        {
          name: 'order-log',
          summary: 'Log one line for each order placed',
          entries: [],
          extra: [],
          paths: ['packages/shop-example/src/shop-app.ts'],
          reached: 0,
          file: 'references/feature-order-log.md',
        },
      ],
      shared: [
        'packages/shop-example/package.json',
        'packages/shop-example/src/build-shop-base.ts',
        'packages/shop-example/src/create-shop-registry.ts',
        'packages/shop-example/src/verify-shop.ts',
      ],
      ignore: [
        '**/*.md',
        '**/*.test.ts',
        'docs/**',
        '.github/**',
        '.agents/**',
        '.claude/**',
        '.codex/**',
        'scripts/**',
        '*',
        'packages/{browser,core,db,gunshi,http,mcp,stream,terminal}/**',
        'packages/shop-example/{tsconfig.json,e2e/**,src/create-wringer-registry.ts,src/feature-files/**,src/shop-clients/**,src/verify-wringer.ts}',
      ],
      markdown: [
        '# Features',
        '',
        "Read a feature's file before you run its journey.",
        '',
        'Write this file with `features --markdown --get markdown`. `lint` fails a hand edit.',
        '',
        '| Feature | Summary | File |',
        '| --- | --- | --- |',
        '| place-order | Place an order from the shop page | [feature-place-order.md](feature-place-order.md) |',
        '| order-failure | Show on the page that an order failed | [feature-order-failure.md](feature-order-failure.md) |',
        '| list-orders | List the placed orders through the orders API | [feature-list-orders.md](feature-list-orders.md) |',
        '| order-log | Log one line for each order placed | [feature-order-log.md](feature-order-log.md) |',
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
