import { expect, onTestFinished, test } from 'bun:test';
import type { StatePort } from '../state/create-file-state.ts';
import { createRepoState } from '../state/create-repo-state.ts';
import { buildMockEnvelope } from '../test-utils/build-mock-envelope.ts';
import { createShopWringer } from '../test-utils/create-shop-wringer.ts';
import { createTestRepo } from '../test-utils/create-test-repo.ts';
import { seedRun } from '../test-utils/seed-run.ts';
import { writeJourneyFailureLog } from './write-journey-failure-log.ts';

async function setupTest() {
  const repo = await createTestRepo();

  const wringer = createShopWringer();
  const state = createRepoState(repo.root, wringer.stateDir);

  onTestFinished(() => {
    repo.remove();
  });

  return {
    state,
    startCurrentRun: async (target: string, runID: string) => {
      await seedRun(state, runID);

      await state.writePointers((pointers) => ({
        ...pointers,
        currentRun: { ...pointers.currentRun, [target]: runID },
      }));
    },
    writeLog: (env: Readonly<Record<string, string>>) =>
      writeJourneyFailureLog(
        wringer,
        buildMockEnvelope({
          ok: false,
          error: { code: 'usage', message: 'Unknown flag.', hint: null },
        }),
        { state, env, now: new Date('2026-11-04T10:00:01.000Z') },
      ),
    writeMessage: (message: string, env: Readonly<Record<string, string>>) =>
      writeJourneyFailureLog(
        wringer,
        buildMockEnvelope({ ok: false, error: { code: 'usage', message, hint: null } }),
        { state, env, now: new Date('2026-11-04T10:00:01.000Z') },
      ),
    writeLogTo: (refusingState: StatePort, env: Readonly<Record<string, string>>) =>
      writeJourneyFailureLog(
        wringer,
        buildMockEnvelope({
          ok: false,
          error: { code: 'usage', message: 'Unknown flag.', hint: null },
        }),
        { state: refusingState, env, now: new Date('2026-11-04T10:00:01.000Z') },
      ),
  };
}

test("it scrubs a secret that only the run's secrets file holds", async () => {
  const ctx = await setupTest();

  await ctx.startCurrentRun('local', 'mf3k2a-7q1z');
  await ctx.state.createSecrets('mf3k2a-7q1z');
  await ctx.state.appendSecret('mf3k2a-7q1z', { name: 'notes.session', value: 'planted-run-only' });

  await ctx.writeMessage('Unknown option: --planted-run-only', {
    WRINGER_JOURNEY: 'journey-7c1e',
    WRINGER_TARGET: 'local',
  });

  const events = await ctx.state.readRunEvents('mf3k2a-7q1z');

  expect(events.at(-1)).toMatchObject({
    envelope: { error: { message: 'Unknown option: --[redacted:notes.session]' } },
  });
});

test('it swallows a log write that fails, so the usage envelope still answers', async () => {
  const ctx = await setupTest();

  await ctx.startCurrentRun('local', 'mf3k2a-7q1z');

  const refusing: StatePort = {
    ...ctx.state,
    appendEvent: () => Promise.reject(new Error('append unavailable')),
  };

  let threw = false;

  try {
    await ctx.writeLogTo(refusing, { WRINGER_JOURNEY: 'journey-7c1e', WRINGER_TARGET: 'local' });
  } catch {
    threw = true;
  }

  expect(threw).toBe(false);
});

test("it logs the failure to the run of the journey's target, with its journey", async () => {
  const ctx = await setupTest();

  await ctx.startCurrentRun('local', 'mf3k2a-7q1z');

  await ctx.writeLog({
    WRINGER_JOURNEY: 'journey-7c1e',
    WRINGER_JOURNEY_LINE: '4',
    WRINGER_TARGET: 'local',
  });

  const events = await ctx.state.readRunEvents('mf3k2a-7q1z');

  expect(events.at(-1)).toMatchObject({
    type: 'envelope',
    drive: false,
    journey: { id: 'journey-7c1e', line: 4 },
  });
});

test('it logs nothing for a call outside a journey', async () => {
  const ctx = await setupTest();

  await ctx.startCurrentRun('local', 'mf3k2a-7q1z');
  await ctx.writeLog({ WRINGER_TARGET: 'local' });

  const events = await ctx.state.readRunEvents('mf3k2a-7q1z');

  expect(events.map((event) => event.type)).toStrictEqual(['run-started']);
});

test('it logs nothing when the target has no run', async () => {
  const ctx = await setupTest();

  await ctx.writeLog({ WRINGER_JOURNEY: 'journey-7c1e', WRINGER_TARGET: 'local' });

  const runs = await ctx.state.listRuns();

  expect(runs).toStrictEqual([]);
});
