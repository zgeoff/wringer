import { expect, test } from 'bun:test';
import { createShopWringer } from '../test-utils/create-shop-wringer.ts';
import { createTestSession } from '../test-utils/create-test-session.ts';

async function setupTest() {
  const wringer = createShopWringer();

  const shop = await createTestSession({ wringer });

  return {
    run: (path: readonly string[], args: unknown = {}) =>
      shop.dispatch(wringer, path, args, { ...shop.session, target: 'local' }),
    readLoggedDrives: async (runID: string) => {
      const events = await shop.state.readRunEvents(runID);

      return events.flatMap((event) =>
        event.type === 'envelope' && event.drive ? [event.envelope.command] : [],
      );
    },
  };
}

test('it returns the text with the evidence of the last command that kept any', async () => {
  const ctx = await setupTest();

  await ctx.run(['up']);
  await ctx.run(['doctor']);

  const receipt = await ctx.run(['action', 'receipt']);

  await ctx.run(['action', 'count']);

  const result = await ctx.run(['judge'], { text: 'The receipt shows the total.' });

  expect({ exitCode: result.exitCode, data: result.envelope.data }).toStrictEqual({
    exitCode: 0,
    data: { text: 'The receipt shows the total.', evidence: receipt.envelope.evidence },
  });
});

test('it returns no evidence when no command of the run kept any', async () => {
  const ctx = await setupTest();

  await ctx.run(['up']);

  const result = await ctx.run(['judge'], { text: 'The page is blank.' });

  expect(result.envelope.data).toStrictEqual({ text: 'The page is blank.', evidence: [] });
});

test('it refuses to judge on a target with no running run', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['judge'], { text: 'The page is blank.' });

  expect({ exitCode: result.exitCode, code: result.envelope.error?.code }).toStrictEqual({
    exitCode: 3,
    code: 'not-running',
  });
});

test('it never counts a judge as a drive in the run log', async () => {
  const ctx = await setupTest();

  await ctx.run(['up']);
  await ctx.run(['doctor']);
  await ctx.run(['action', 'receipt']);

  const judged = await ctx.run(['judge'], { text: 'The receipt shows the total.' });
  const drives = await ctx.readLoggedDrives(judged.envelope.instance ?? '');

  expect(drives).toStrictEqual(['action.receipt']);
});
