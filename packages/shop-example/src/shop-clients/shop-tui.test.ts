import { expect, onTestFinished, test } from 'bun:test';
import { join } from 'node:path';
import { waitFor } from '@zgeoff/testing';

function setupTest() {
  const shop = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: () => Response.json([]) });

  onTestFinished(() => shop.stop(true));

  const output: string[] = [];

  const screen = Bun.spawn(['bun', join(import.meta.dir, 'shop-tui.ts')], {
    env: { ...process.env, SHOP_URL: shop.url.origin },
    terminal: {
      data: (_, chunk) => {
        output.push(new TextDecoder().decode(chunk));
      },
    },
  });

  onTestFinished(() => {
    screen.kill();
  });

  return { shop, screen, readOutput: () => output.join('') };
}

test('it keeps running after a refresh that finds the shop gone, and quits on q', async () => {
  const ctx = setupTest();

  await waitFor(() => {
    expect(ctx.readOutput()).toInclude('[q] quit');
  });

  await ctx.shop.stop(true);

  ctx.screen.terminal?.write('r');

  await waitFor(() => {
    expect(ctx.readOutput()).toInclude('Refresh failed:');
  });

  ctx.screen.terminal?.write('q');

  const exitCode = await ctx.screen.exited;

  expect(exitCode).toBe(0);
});
