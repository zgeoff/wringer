import { expect, test } from 'bun:test';
import { createShopWringer } from '../../packages/core/src/test-utils/create-shop-wringer.ts';
import { createTestSession } from '../../packages/core/src/test-utils/create-test-session.ts';
import { buildTimedWringer } from './build-timed-wringer.ts';

async function setupTest() {
  const times: number[] = [];

  const wringer = buildTimedWringer(createShopWringer(), (elapsedMs) => {
    times.push(elapsedMs);
  });

  const shop = await createTestSession({ wringer });

  return {
    times,
    run: (path: readonly string[], args: unknown = {}) =>
      shop.dispatch(wringer, path, args, { ...shop.session, target: 'local' }),
  };
}

test('it reports the time of the run of a repo command', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['stock']);

  expect({ data: result.envelope.data, times: ctx.times }).toStrictEqual({
    data: { text: '12' },
    times: [expect.toBeWithin(0, 5000)],
  });
});

test('it reports the time of the run of an action', async () => {
  const ctx = await setupTest();

  await ctx.run(['up']);

  const result = await ctx.run(['action', 'count']);

  expect({ ok: result.envelope.ok, times: ctx.times }).toStrictEqual({
    ok: true,
    times: [expect.toBeWithin(0, 5000)],
  });
});

test('it reports the time of the run of a driver command', async () => {
  const ctx = await setupTest();

  await ctx.run(['up']);

  const result = await ctx.run(['notes', 'list']);

  expect({ data: result.envelope.data, times: ctx.times }).toStrictEqual({
    data: { notes: [] },
    times: [expect.toBeWithin(0, 5000)],
  });
});

test('it reports no time for a built-in command, which drives nothing', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['use'], { feature: 'checkout' });

  expect({ ok: result.envelope.ok, times: ctx.times }).toStrictEqual({ ok: true, times: [] });
});
