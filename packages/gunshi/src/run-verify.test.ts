import { expect, onTestFinished, test } from 'bun:test';
import { join } from 'node:path';
import { createRepoState } from '@wringer/core';
import { createTestRepo } from '@wringer/core/test-utils/create-test-repo.ts';
import invariant from 'tiny-invariant';
import { z } from 'zod';
import { createCLIRunner } from './test-utils/create-cli-runner.ts';

// These tests start the demo repo's verify script as a process, so `up` and `attach` start the real
// supervisor process, detached, as they do for a repo. Each event line and the final envelope the
// script prints are checked against the published schema.
async function setupTest() {
  const repo = await createTestRepo();

  const cli = createCLIRunner({
    script: join(import.meta.dir, 'test-utils', 'demo-cli.ts'),
    cwd: repo.root,
    onCleanup: onTestFinished,
  });

  onTestFinished(async () => {
    await cli.runToEnd(['down', '--target', 'local'], 10_000);
    await cli.runToEnd(['detach', '--target', 'prod'], 10_000);

    repo.remove();
  });

  const state = createRepoState(repo.root, '.wringer');

  return {
    run: cli.run,
    readRun: (runID: string) => state.readRun(runID),
  };
}

test('it starts the app under a supervisor process with `up`, and stops it with `down`', async () => {
  const ctx = await setupTest();

  await ctx.run('up');

  const status = await ctx.run('status');
  const down = await ctx.run('down');

  expect({
    status: status.envelope.data,
    down: down.envelope.data,
    errors: [...status.errors, ...down.errors],
  }).toStrictEqual({
    status: expect.objectContaining({
      status: 'running',
      endpoints: { web: 'http://127.0.0.1:4300' },
    }),
    down: { run: expect.any(String), stopped: true },
    errors: [],
  });
});

test('it reuses the live run when `up` runs again', async () => {
  const ctx = await setupTest();
  const first = await ctx.run('up');
  const second = await ctx.run('up');

  expect(second.envelope.data).toStrictEqual({
    ...z.looseObject({}).parse(first.envelope.data),
    reused: true,
  });
});

test('it marks a run whose supervisor was killed as crashed, and starts a new one with `up`', async () => {
  const ctx = await setupTest();
  const first = await ctx.run('up');
  const run = await ctx.readRun(z.object({ run: z.string() }).parse(first.envelope.data).run);

  invariant(run?.supervisor, 'The run has no supervisor.');

  process.kill(run.supervisor.pid, 'SIGKILL');

  const status = await ctx.run('status');
  const second = await ctx.run('up');

  expect({ status: status.envelope.data, second: second.envelope.data }).toStrictEqual({
    status: expect.objectContaining({ instance: run.runID, status: 'crashed' }),
    second: expect.objectContaining({ status: 'running', reused: false }),
  });
});

test('it answers each `status` while other commands read and write the same run', async () => {
  const ctx = await setupTest();

  await ctx.run('up');

  const answers = await Promise.all(
    ['status', 'doctor', 'status', 'doctor', 'status'].map((command) => ctx.run(command)),
  );

  expect(answers.map((answer) => answer.envelope.ok)).toStrictEqual([true, true, true, true, true]);
});

test('it exits with code 2 and a usage envelope for an unknown command', async () => {
  const ctx = await setupTest();
  const result = await ctx.run('restock-everything');

  expect({
    exitCode: result.exitCode,
    ok: result.envelope.ok,
    code: result.envelope.error?.code,
    errors: result.errors,
  }).toStrictEqual({ exitCode: 2, ok: false, code: 'usage', errors: [] });
});

test('it drives an action with each flag type on an attached target', async () => {
  const ctx = await setupTest();

  await ctx.run('attach', '--target', 'prod');
  await ctx.run('doctor', '--target', 'prod');

  const result = await ctx.run(
    'action',
    'greet',
    '--target',
    'prod',
    '--name',
    'Ines',
    '--times',
    '2',
    '--tags',
    'new',
    '--tags',
    'vip',
    '--loud',
  );

  expect({
    exitCode: result.exitCode,
    data: result.envelope.data,
    errors: result.errors,
  }).toStrictEqual({
    exitCode: 0,
    data: { greeting: 'HELLO Ines HELLO Ines', tags: ['new', 'vip'] },
    errors: [],
  });
});

test("it streams the doctor's check events before its envelope, each in the published schema", async () => {
  const ctx = await setupTest();

  await ctx.run('attach', '--target', 'prod');

  const result = await ctx.run('doctor', '--target', 'prod');

  expect({
    events: result.events,
    last: result.envelope.command,
    errors: result.errors,
  }).toStrictEqual({ events: ['check', 'check'], last: 'doctor', errors: [] });
});
