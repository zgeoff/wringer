import { expect, test } from 'bun:test';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buildRunPaths } from '../state/build-state-paths.ts';
import { createShopWringer } from '../test-utils/create-shop-wringer.ts';
import { createTestSession } from '../test-utils/create-test-session.ts';
import type { SupervisorPort } from '../types.ts';
import { WringerError } from '../wringer-error.ts';

async function setupTest() {
  const wringer = createShopWringer();

  const shop = await createTestSession({ wringer });

  return {
    state: shop.state,
    readPointers: () => shop.state.readPointers(),
    streamsOf: (runID: string) =>
      buildRunPaths(join(shop.repo.root, wringer.stateDir), runID).streams,
    manifestOf: (runID: string) =>
      buildRunPaths(join(shop.repo.root, wringer.stateDir), runID).manifest,

    // The session with a supervisor port of the test's own, such as one whose run ends mid-call.
    runWithSupervisor: (supervisor: SupervisorPort, path: readonly string[]) =>
      shop.dispatch(wringer, path, {}, { ...shop.session, supervisor, target: 'local' }),
    run: (target: string, path: readonly string[], args: unknown = {}) =>
      shop.dispatch(wringer, path, args, { ...shop.session, target }),

    // The registry as a later version of the repo declares it, with one target removed.
    runWithoutTarget: (removed: string, path: readonly string[], args: unknown) =>
      shop.dispatch(
        { ...wringer, targets: new Map([...wringer.targets].filter(([name]) => name !== removed)) },
        path,
        args,
        { ...shop.session, target: undefined },
      ),
  };
}

test('#use marks the cursors of the current target run', async () => {
  const ctx = await setupTest();
  const up = await ctx.run('local', ['up']);

  const streams = ctx.streamsOf(up.envelope.instance ?? '');

  await mkdir(streams, { recursive: true });
  await writeFile(join(streams, 'app.ndjson'), '{"at":"t","line":"booted"}\n');

  const result = await ctx.run('local', ['use'], { feature: 'checkout' });

  expect(result.envelope.data).toStrictEqual({
    target: null,
    feature: 'checkout',
    cursors: { app: 27 },
  });
});

test('#use --target warns with feature-kept when the current feature stays set', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['use'], { target: 'local', feature: 'checkout' });

  const result = await ctx.run('local', ['use'], { target: 'archive' });

  expect({ ok: result.envelope.ok, warnings: result.envelope.warnings }).toStrictEqual({
    ok: true,
    warnings: [
      {
        code: 'feature-kept',
        message:
          'The current feature is still checkout, so later commands count towards its verdict.',
        hint: 'Run `use --feature <feature>` with the feature you drive next.',
      },
    ],
  });
});

test('#use --target gives no warning when it names the target already in use', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['use'], { feature: 'checkout' });

  const result = await ctx.run('local', ['use'], { target: 'local' });

  expect(result.envelope.warnings).toStrictEqual([]);
});

test('#use --target gives no warning when it sets the feature too', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['use'], { target: 'local', feature: 'checkout' });

  const result = await ctx.run('local', ['use'], { target: 'archive', feature: 'checkout' });

  expect(result.envelope.warnings).toStrictEqual([]);
});

test('#use --target selects a target after the registry dropped the saved one', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['use'], { target: 'archive' });

  const result = await ctx.runWithoutTarget('archive', ['use'], { target: 'local' });
  const pointers = await ctx.readPointers();

  expect({ exitCode: result.exitCode, target: pointers.target }).toStrictEqual({
    exitCode: 0,
    target: 'local',
  });
});

test('#use treats a target named after an inherited object key as one with no run', async () => {
  const ctx = await setupTest();
  const result = await ctx.run('constructor', ['use'], { feature: 'checkout' });

  expect({ exitCode: result.exitCode, data: result.envelope.data }).toStrictEqual({
    exitCode: 0,
    data: { target: null, feature: 'checkout', cursors: {} },
  });
});

test('#status treats a target named after an inherited object key as one with no run', async () => {
  const ctx = await setupTest();
  const result = await ctx.run('constructor', ['status']);

  expect({ exitCode: result.exitCode, code: result.envelope.error?.code }).toStrictEqual({
    exitCode: 0,
    code: undefined,
  });
});

test('#use saves the run that its cursors belong to', async () => {
  const ctx = await setupTest();
  const up = await ctx.run('local', ['up']);

  await ctx.run('local', ['use'], { feature: 'checkout' });

  const pointers = await ctx.readPointers();

  expect(pointers.cursorsRun).toBe(up.envelope.instance ?? '');
});

test('#use --target drops the run of cursors it no longer holds', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['use'], { feature: 'checkout' });
  await ctx.run('local', ['use'], { target: 'prod' });

  const pointers = await ctx.readPointers();

  expect(pointers.cursorsRun).toBeUndefined();
});

test('#use --target marks the cursors of the run of the target it selects', async () => {
  const ctx = await setupTest();
  const up = await ctx.run('local', ['up']);

  const streams = ctx.streamsOf(up.envelope.instance ?? '');

  await mkdir(streams, { recursive: true });
  await writeFile(join(streams, 'app.ndjson'), '{"at":"t","line":"booted"}\n');

  const result = await ctx.run('local', ['use'], { target: 'prod' });

  expect(result.envelope.data).toStrictEqual({ target: 'prod', feature: null, cursors: {} });
});

test('#features lists each feature with its summary, area and file, with no run', async () => {
  const ctx = await setupTest();
  const result = await ctx.run('local', ['features']);

  expect({ ok: result.envelope.ok, instance: result.envelope.instance }).toStrictEqual({
    ok: true,
    instance: null,
  });

  expect(result.envelope.data).toStrictEqual({
    features: [
      {
        name: 'checkout',
        summary: 'Pay for the cart',
        area: 'Cart',
        file: 'references/feature-checkout.md',
      },
      {
        name: 'search',
        summary: 'Find a product',
        area: 'Catalogue',
        file: 'references/feature-search.md',
      },
    ],
  });
});

test('#features --markdown adds the features file, with each feature under its area in registry order', async () => {
  const ctx = await setupTest();
  const result = await ctx.run('local', ['features'], { markdown: true });

  expect(result.envelope.data).toStrictEqual({
    features: [
      {
        name: 'checkout',
        summary: 'Pay for the cart',
        area: 'Cart',
        file: 'references/feature-checkout.md',
      },
      {
        name: 'search',
        summary: 'Find a product',
        area: 'Catalogue',
        file: 'references/feature-search.md',
      },
    ],
    markdown: [
      '# Features',
      '',
      '## Cart',
      '',
      '- [checkout](feature-checkout.md): Pay for the cart',
      '',
      '## Catalogue',
      '',
      '- [search](feature-search.md): Find a product',
    ].join('\n'),
  });
});

test('#status reports a running run whose supervisor is gone as crashed', async () => {
  const ctx = await setupTest();

  await ctx.state.appendEvent('gone-run', {
    type: 'run-started',
    at: '2026-11-04T10:00:00.000Z',
    target: 'local',
    mode: 'launch',
  });

  await ctx.state.appendEvent('gone-run', {
    type: 'supervisor-ready',
    at: '2026-11-04T10:00:01.000Z',
    pid: 1,
    socket: '/nonexistent/wringer.sock',
  });

  await ctx.state.appendEvent('gone-run', { type: 'run-ready', at: '2026-11-04T10:00:02.000Z' });
  await ctx.state.writePointers((current) => ({ ...current, currentRun: { local: 'gone-run' } }));

  const result = await ctx.run('local', ['status']);

  expect(result.envelope.data).toStrictEqual({
    target: 'local',
    mode: 'launch',
    access: 'read-write',
    instance: 'gone-run',
    status: 'crashed',
    doctor: 'none',
    feature: null,
    evidence: expect.any(String),
    endpoints: {},
    services: [],
    cursors: {},
  });
});

test('#status records the run whose supervisor is gone as crashed', async () => {
  const ctx = await setupTest();

  await ctx.state.appendEvent('gone-run', {
    type: 'run-started',
    at: '2026-11-04T10:00:00.000Z',
    target: 'local',
    mode: 'launch',
  });

  await ctx.state.appendEvent('gone-run', {
    type: 'supervisor-ready',
    at: '2026-11-04T10:00:01.000Z',
    pid: 1,
    socket: '/nonexistent/wringer.sock',
  });

  await ctx.state.appendEvent('gone-run', { type: 'run-ready', at: '2026-11-04T10:00:02.000Z' });
  await ctx.state.writePointers((current) => ({ ...current, currentRun: { local: 'gone-run' } }));
  await ctx.run('local', ['status']);

  const view = await ctx.state.readRun('gone-run');

  expect(view?.status).toBe('crashed');
});

test('#status reports a run whose supervisor answers as running', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);

  const result = await ctx.run('local', ['status']);

  expect(result.envelope.data).toStrictEqual({
    target: 'local',
    mode: 'launch',
    access: 'read-write',
    instance: expect.any(String),
    status: 'running',
    doctor: 'none',
    feature: null,
    evidence: expect.any(String),
    endpoints: expect.any(Object),
    services: expect.any(Array),
    cursors: expect.any(Object),
  });
});

test('#status records the crash of a run whose supervisor is gone in its manifest', async () => {
  const ctx = await setupTest();

  await ctx.state.appendEvent('gone-run', {
    type: 'run-started',
    at: '2026-11-04T10:00:00.000Z',
    target: 'local',
    mode: 'launch',
  });

  await ctx.state.appendEvent('gone-run', {
    type: 'supervisor-ready',
    at: '2026-11-04T10:00:01.000Z',
    pid: 1,
    socket: '/nonexistent/wringer.sock',
  });

  await ctx.state.appendEvent('gone-run', { type: 'run-ready', at: '2026-11-04T10:00:02.000Z' });
  await ctx.state.writePointers((current) => ({ ...current, currentRun: { local: 'gone-run' } }));
  await ctx.run('local', ['status']);

  const manifest: unknown = await Bun.file(ctx.manifestOf('gone-run')).json();

  expect(manifest).toStrictEqual({
    target: 'local',
    instance: 'gone-run',
    mode: 'launch',
    tree: null,
    revision: null,
    status: 'crashed',
    doctor: { state: 'none', results: [] },
    startedAt: '2026-11-04T10:00:00.000Z',
    endedAt: null,
  });
});

test('#status reports a run that ended while its supervisor was asked as ended', async () => {
  const ctx = await setupTest();

  await ctx.state.appendEvent('gone-run', {
    type: 'run-started',
    at: '2026-11-04T10:00:00.000Z',
    target: 'local',
    mode: 'launch',
  });

  await ctx.state.appendEvent('gone-run', {
    type: 'supervisor-ready',
    at: '2026-11-04T10:00:01.000Z',
    pid: 1,
    socket: '/nonexistent/wringer.sock',
  });

  await ctx.state.appendEvent('gone-run', { type: 'run-ready', at: '2026-11-04T10:00:02.000Z' });
  await ctx.state.writePointers((current) => ({ ...current, currentRun: { local: 'gone-run' } }));

  const result = await ctx.runWithSupervisor(
    {
      start: () => Promise.resolve(),
      call: async () => {
        await ctx.state.appendEvent('gone-run', {
          type: 'run-ended',
          at: '2026-11-04T10:05:00.000Z',
        });

        throw new WringerError('not-running', { message: 'Nothing listens on the socket.' });
      },
    },
    ['status'],
  );

  expect(result.envelope.data).toStrictEqual({
    target: 'local',
    mode: 'launch',
    access: 'read-write',
    instance: 'gone-run',
    status: 'ended',
    doctor: 'none',
    feature: null,
    evidence: expect.any(String),
    endpoints: {},
    services: [],
    cursors: {},
  });
});
