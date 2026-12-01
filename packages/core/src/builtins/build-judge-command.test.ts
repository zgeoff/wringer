import { expect, test } from 'bun:test';
import { local } from '../host/local.ts';
import { createWringer } from '../registry/create-wringer.ts';
import { createShopWringer } from '../test-utils/create-shop-wringer.ts';
import { createTestSession } from '../test-utils/create-test-session.ts';
import { notes } from '../test-utils/notes.ts';

// `judging` is a registry whose feature `notebook` names `judge`, and whose notes driver config
// throws once `breakConfig` is called.
async function setupTest() {
  const wringer = createShopWringer();
  let broken = false;

  const judging = createWringer({ name: 'judging' })
    .use(notes({ prefix: '' }))
    .target('local', {
      mode: 'attach',
      access: 'read-write',
      host: local(),
      drivers: {
        notes: () => {
          if (broken) {
            throw new Error('The notes config broke.');
          }

          return {};
        },
      },
    })
    .feature({ name: 'notebook', summary: 'Keep notes', paths: ['src/**'], commands: ['judge'] })
    .build();

  const shop = await createTestSession({ wringer });
  const judgingShop = await createTestSession({ wringer: judging });

  const readDrives = async (state: typeof shop.state, runID: string) => {
    const events = await state.readRunEvents(runID);

    return events.flatMap((event) =>
      event.type === 'envelope' && event.drive ? [event.envelope.command] : [],
    );
  };

  return {
    run: (path: readonly string[], args: unknown = {}) =>
      shop.dispatch(wringer, path, args, { ...shop.session, target: 'local' }),
    readLoggedDrives: (runID: string) => readDrives(shop.state, runID),
    runJudging: (path: readonly string[], args: unknown = {}) =>
      judgingShop.dispatch(judging, path, args, { ...judgingShop.session, target: 'local' }),
    readJudgingDrives: (runID: string) => readDrives(judgingShop.state, runID),
    breakConfig: () => {
      broken = true;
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

test('it never counts a judge as a drive when the feature names judge', async () => {
  const ctx = await setupTest();

  await ctx.runJudging(['attach']);
  await ctx.runJudging(['doctor']);
  await ctx.runJudging(['use'], { feature: 'notebook' });

  const judged = await ctx.runJudging(['judge'], { text: 'The note shows.' });
  const drives = await ctx.readJudgingDrives(judged.envelope.instance ?? '');

  expect({ ok: judged.envelope.ok, drives }).toStrictEqual({ ok: true, drives: [] });
});

test('it judges without opening a driver whose config fails', async () => {
  const ctx = await setupTest();

  await ctx.runJudging(['attach']);

  ctx.breakConfig();

  const result = await ctx.runJudging(['judge'], { text: 'The note shows.' });

  expect({ exitCode: result.exitCode, error: result.envelope.error }).toStrictEqual({
    exitCode: 0,
    error: null,
  });
});
