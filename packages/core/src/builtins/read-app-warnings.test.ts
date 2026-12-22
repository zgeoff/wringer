import { expect, test } from 'bun:test';
import { mkdir, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buildRunPaths } from '../state/build-state-paths.ts';
import { createShopWringer } from '../test-utils/create-shop-wringer.ts';
import { createTestSession } from '../test-utils/create-test-session.ts';
import type { Wringer } from '../types.ts';

async function setupTest() {
  const base = createShopWringer();

  const shop = await createTestSession({ wringer: base });

  const deployment: { revision: () => string } = { revision: () => 'unset' };

  // The shop registry whose attach target `prod` reads its revision from what a test deploys, with
  // its verify skill in `.claude/skills/verify`.
  const wringer: Wringer = {
    ...base,
    skillFolder: '.claude/skills/verify',
    targets: new Map(
      [...base.targets].map(([name, target]) => [
        name,
        target.mode === 'attach' && name === 'prod'
          ? { ...target, revision: () => deployment.revision() }
          : target,
      ]),
    ),
  };

  return {
    root: shop.repo.root,
    state: shop.state,
    run: (target: string, path: readonly string[], args: unknown = {}) =>
      shop.dispatch(wringer, path, args, { ...shop.session, target }),
    readManifest: (runID: string): Promise<unknown> =>
      Bun.file(buildRunPaths(join(shop.repo.root, wringer.stateDir), runID).manifest).json(),
    readHead: async () => {
      const head = await shop.repo.git('rev-parse', 'HEAD');

      return head.trim();
    },
    deploy: (revision: string) => {
      deployment.revision = () => revision;
    },
    breakRevision: () => {
      deployment.revision = () => {
        throw new Error('The version page answered 503.');
      };
    },
  };
}

test('#doctor passes, and warns with stale-app, once a file changed after the app started', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);

  await writeFile(join(ctx.root, 'pay.ts'), 'export const pay = 2;\n');

  const result = await ctx.run('local', ['doctor']);
  const view = await ctx.state.readRun(result.envelope.instance ?? '');

  expect({
    ok: result.envelope.ok,
    exitCode: result.exitCode,
    doctor: view?.doctor,
    warnings: result.envelope.warnings,
  }).toStrictEqual({
    ok: true,
    exitCode: 0,
    doctor: 'passed',
    warnings: [
      {
        code: 'stale-app',
        message:
          'The worktree changed since the app started, so the app runs code from before the last edit.',
        hint: 'Run `up --restart --target local`, then check again.',
      },
    ],
  });
});

test('#doctor gives no warning while the worktree is as the app started from it', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);

  const result = await ctx.run('local', ['doctor']);

  expect(result.envelope.warnings).toStrictEqual([]);
});

test('#doctor gives no warning after an edit to the verify skill alone', async () => {
  const ctx = await setupTest();

  const skill = join(ctx.root, '.claude', 'skills', 'verify');

  await mkdir(skill, { recursive: true });
  await writeFile(join(skill, 'map.md'), '# map\n');

  await ctx.run('local', ['up']);

  await writeFile(join(skill, 'map.md'), '# map, edited\n');

  const result = await ctx.run('local', ['doctor']);

  expect(result.envelope.warnings).toStrictEqual([]);
});

test('#doctor gives no warning after an edit to the folder a linked verify skill points at', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.root, '.agents', 'skills', 'verify'), { recursive: true });
  await mkdir(join(ctx.root, '.claude'), { recursive: true });
  await symlink('../.agents/skills', join(ctx.root, '.claude', 'skills'));
  await writeFile(join(ctx.root, '.agents', 'skills', 'verify', 'map.md'), '# map\n');

  await ctx.run('local', ['up']);

  await writeFile(join(ctx.root, '.agents', 'skills', 'verify', 'map.md'), '# map, edited\n');

  const result = await ctx.run('local', ['doctor']);

  expect(result.envelope.warnings).toStrictEqual([]);
});

test('#doctor still warns with stale-app after an edit outside the verify skill', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);

  await writeFile(join(ctx.root, 'pay.ts'), 'export const pay = 2;\n');

  const result = await ctx.run('local', ['doctor']);

  expect(result.envelope.warnings.map((warning) => warning.code)).toStrictEqual(['stale-app']);
});

test('#doctor fails with environment, and records no result, when git cannot read the worktree', async () => {
  const ctx = await setupTest();
  const up = await ctx.run('local', ['up']);

  await writeFile(join(ctx.root, '.git', 'index'), 'not an index');

  const result = await ctx.run('local', ['doctor']);
  const view = await ctx.state.readRun(up.envelope.instance ?? '');

  expect({ code: result.envelope.error?.code, doctor: view?.doctor }).toStrictEqual({
    code: 'environment',
    doctor: 'none',
  });
});

test('#attach stores the commit the deployment runs as the revision of the run', async () => {
  const ctx = await setupTest();
  const head = await ctx.readHead();

  ctx.deploy(head.slice(0, 12));

  const result = await ctx.run('prod', ['attach']);
  const view = await ctx.state.readRun(result.envelope.instance ?? '');
  const manifest = await ctx.readManifest(result.envelope.instance ?? '');

  expect({
    ok: result.envelope.ok,
    revision: view?.revision,
    tree: view?.tree,
    manifest,
  }).toStrictEqual({
    ok: true,
    revision: head,
    tree: null,
    manifest: expect.objectContaining({ revision: head, status: 'running' }),
  });
});

test('#attach starts the run, and warns with revision-differs, when the revision cannot be read', async () => {
  const ctx = await setupTest();

  ctx.breakRevision();

  const result = await ctx.run('prod', ['attach']);
  const view = await ctx.state.readRun(result.envelope.instance ?? '');

  expect({
    ok: result.envelope.ok,
    status: view?.status,
    revision: view?.revision,
    warnings: result.envelope.warnings,
  }).toStrictEqual({
    ok: true,
    status: 'running',
    revision: null,
    warnings: [
      {
        code: 'revision-differs',
        message: expect.stringContaining('The revision of prod could not be read'),
        hint: 'Check the target, then run the command again.',
      },
    ],
  });
});

test('#doctor passes, and warns with revision-differs, when the revision can no longer be read', async () => {
  const ctx = await setupTest();
  const head = await ctx.readHead();

  ctx.deploy(head);

  await ctx.run('prod', ['attach']);

  ctx.breakRevision();

  const result = await ctx.run('prod', ['doctor']);

  expect({
    ok: result.envelope.ok,
    codes: result.envelope.warnings.map((warning) => warning.code),
  }).toStrictEqual({ ok: true, codes: ['revision-differs'] });
});

test('#doctor reads no revision on an attach target that declares none', async () => {
  const ctx = await setupTest();

  await ctx.run('archive', ['attach']);

  const result = await ctx.run('archive', ['doctor']);

  expect({ ok: result.envelope.ok, warnings: result.envelope.warnings }).toStrictEqual({
    ok: true,
    warnings: [],
  });
});
