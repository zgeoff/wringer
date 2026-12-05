import { expect, test } from 'bun:test';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { reportSchema } from '@wringer/core';
import { createTestSession } from '@wringer/core/test-utils/create-test-session.ts';
import { updateEnv } from '@zgeoff/testing';
import { z } from 'zod';
import { createShopRegistry } from './create-shop-registry.ts';
import { createWringerRegistry } from './create-wringer-registry.ts';
import { getUnplacedPackages, smokeFeatures } from './feature-files/build-feature-files.ts';

async function setupTest() {
  const registry = createWringerRegistry();

  const shop = await createTestSession({ wringer: registry });

  return {
    registry,
    session: shop.session,
    dispatch: shop.dispatch,
    root: shop.repo.root,
    writeFiles: async (paths: readonly string[]) => {
      for (const path of paths) {
        await mkdir(dirname(join(shop.repo.root, path)), { recursive: true });
        await writeFile(join(shop.repo.root, path), 'changed\n');
      }
    },
    readTrackedFiles: async () => {
      const child = Bun.spawn(['git', 'ls-files', '-z'], {
        cwd: join(import.meta.dir, '..', '..', '..'),
        stdout: 'pipe',
      });

      const listing = await new Response(child.stdout).text();

      return listing.split('\0').filter((path) => path !== '');
    },
    readReport: async () => {
      const result = await shop.dispatch(
        registry,
        ['report'],
        {},
        { ...shop.session, target: 'local' },
      );

      return z.strictObject({ report: reportSchema }).loose().parse(result.envelope.data).report;
    },
  };
}

test('it lists the same secrets, targets, commands and doctor checks in the wringer and shop registries', () => {
  const wringer = createWringerRegistry();
  const shop = createShopRegistry();

  const describeRegistry = (registry: typeof wringer) => ({
    secrets: registry.secrets,
    targets: [...registry.targets.entries()].map(([name, target]) => [
      name,
      target.mode,
      target.access,
    ]),
    drivers: registry.drivers.map((driver) => driver.name),
    commands: [...registry.commands.keys()],
    checks: registry.checks.map((check) => check.name),
  });

  expect(describeRegistry(wringer)).toStrictEqual(describeRegistry(shop));
  expect(wringer.commands.has('action place-order')).toBeTrue();
  expect(wringer.checks.map((check) => check.name)).toStrictEqual(['orders-api']);
});

test('it names the wringer registry and registers one feature for each package', () => {
  const registry = createWringerRegistry();

  expect({
    name: registry.name,
    features: registry.features.map((feature) => feature.name),
  }).toStrictEqual({
    name: 'wringer',
    features: [
      'browser-driver',
      'http-driver',
      'db-driver',
      'stream-driver',
      'terminal-driver',
      'mcp-driver',
      'core',
      'cli',
      'guide',
    ],
  });
});

test('it names `features` as the cli command and `guide` as the guide command, and no other', () => {
  const registry = createWringerRegistry();

  expect(
    registry.features
      .filter((feature) => feature.commands !== undefined)
      .map((feature) => [feature.name, feature.commands]),
  ).toStrictEqual([
    ['cli', ['features']],
    ['guide', ['guide']],
  ]);
});

test('it leaves every verdict fresh after a change only to a test file or a README', async () => {
  const ctx = await setupTest();

  await ctx.writeFiles(['packages/core/src/run-thing.test.ts', 'packages/http/README.md']);

  const report = await ctx.readReport();

  expect(report.features.map((feature) => feature.changed)).toStrictEqual(
    report.features.map(() => false),
  );

  expect(report.unmapped).toStrictEqual([]);
  expect(report.complete).toBeTrue();
});

test('it marks the core and cli features changed after a change to a core source file', async () => {
  const ctx = await setupTest();

  await ctx.writeFiles(['packages/core/src/run-thing.ts']);

  const report = await ctx.readReport();

  expect(
    report.features.filter((feature) => feature.changed).map((feature) => feature.name),
  ).toStrictEqual(['core', 'cli']);
});

test('it maps every tracked file to a feature, a shared glob or an ignore glob', async () => {
  const ctx = await setupTest();
  const tracked = await ctx.readTrackedFiles();

  await ctx.writeFiles(tracked);

  const report = await ctx.readReport();

  expect(report.unmapped).toStrictEqual([]);
});

test('it runs only the smoke journeys after a change to a core file', async () => {
  const ctx = await setupTest();

  await ctx.writeFiles([
    'packages/gunshi/src/run-thing.ts',
    'packages/shop-example/src/shop-app.ts',
  ]);

  const report = await ctx.readReport();

  expect(
    report.features.filter((feature) => feature.changed).map((feature) => feature.name),
  ).toStrictEqual(['core', 'cli']);

  expect(report.unmapped).toStrictEqual([]);
});

test('it runs the smoke journeys and the driver after a change to a driver file', async () => {
  const ctx = await setupTest();

  await ctx.writeFiles(['packages/http/src/run-thing.ts']);

  const report = await ctx.readReport();

  expect(
    report.features.filter((feature) => feature.changed).map((feature) => feature.name),
  ).toStrictEqual(['http-driver', 'core', 'cli']);
});

test('it runs the first smoke journey alone after a change to the verify tool', async () => {
  const ctx = await setupTest();

  await ctx.writeFiles([
    'packages/shop-example/src/create-wringer-registry.ts',
    'packages/shop-example/src/feature-files/build-feature-files.ts',
  ]);

  const report = await ctx.readReport();

  expect(
    report.features.filter((feature) => feature.changed).map((feature) => feature.name),
  ).toStrictEqual([smokeFeatures[0]]);

  expect(report.unmapped).toStrictEqual([]);
});

test('it runs only the driver that uses a part of the shop app after a change to that part', async () => {
  const ctx = await setupTest();

  await ctx.writeFiles(['packages/shop-example/src/shop-clients/shop-mcp.ts']);

  const report = await ctx.readReport();

  expect(
    report.features.filter((feature) => feature.changed).map((feature) => feature.name),
  ).toStrictEqual(['mcp-driver', 'core', 'cli']);
});

test('it needs no verdict after a change only to a dependency file', async () => {
  const ctx = await setupTest();

  await ctx.writeFiles([
    'package.json',
    'packages/core/package.json',
    'bun.lock',
    '.bun-version',
    '.release-please-manifest.json',
    'release-please-config.json',
    'bunfig.toml',
  ]);

  const report = await ctx.readReport();

  expect({
    changed: report.features.map((feature) => feature.changed),
    unmapped: report.unmapped,
    complete: report.complete,
  }).toStrictEqual({
    changed: report.features.map(() => false),
    unmapped: [],
    complete: true,
  });
});

test('it leaves a file in a new package unmapped until a list names it', async () => {
  const ctx = await setupTest();

  await ctx.writeFiles(['packages/new-thing/src/run-thing.ts']);

  const report = await ctx.readReport();

  expect(report.unmapped).toStrictEqual(['packages/new-thing/src/run-thing.ts']);
});

test('it names every workspace package in the core paths, a feature or the ignore list', async () => {
  const ctx = await setupTest();
  const tracked = await ctx.readTrackedFiles();

  expect(tracked.some((path) => path.startsWith('packages/'))).toBeTrue();
  expect(getUnplacedPackages(tracked)).toStrictEqual([]);
});

test('it finds a new package that holds only a manifest and a test helper', () => {
  expect(
    getUnplacedPackages([
      'packages/new-thing/package.json',
      'packages/new-thing/test-utils/make-thing.ts',
      'packages/core/src/run-thing.ts',
    ]),
  ).toStrictEqual(['new-thing']);
});

test('it accepts a new package that only an ignore glob names', () => {
  const files = ['packages/fir/package.json', 'packages/fir/src/run-thing.ts'];

  expect({
    named: getUnplacedPackages(files, ['packages/fir/**']),
    inBraceGroup: getUnplacedPackages(files, ['packages/{fir,spruce}/**']),
    inClass: getUnplacedPackages(
      ['packages/fir/src/{.ts', 'packages/spruce/src/,.ts'],
      ['packages/{fir,spruce}/src/[{,}].ts'],
    ),
    withWildcardOption: getUnplacedPackages(
      ['packages/fir/src/{.ts'],
      ['packages/{fir,*}/src/[{,}].ts'],
    ),
    longerName: getUnplacedPackages(
      ['packages/fir/src/{.ts'],
      ['packages/firewood/**', 'packages/fir*/**'],
    ),
    wildcardOnly: getUnplacedPackages(
      ['packages/fir/src/{.ts', 'packages/elm/src/{.ts'],
      ['packages/{spruce,???}/src/[{,}].ts'],
    ),
    unnamed: getUnplacedPackages(files, ['**/package.json']),
  }).toStrictEqual({
    named: [],
    inBraceGroup: [],
    inClass: [],
    withWildcardOption: [],
    longerName: ['fir'],
    wildcardOnly: ['fir', 'elm'],
    unnamed: ['fir'],
  });
});

test('it leaves the manifest and test helper of a new package unmapped', async () => {
  const ctx = await setupTest();

  await ctx.writeFiles([
    'packages/new-thing/package.json',
    'packages/new-thing/test-utils/make-thing.ts',
  ]);

  const report = await ctx.readReport();

  expect({
    unmapped: report.unmapped.includes('packages/new-thing/package.json'),
    complete: report.complete,
  }).toStrictEqual({
    unmapped: true,
    complete: false,
  });
});

test('it leaves a skill and a hook script out of the unmapped paths', async () => {
  const ctx = await setupTest();

  await ctx.writeFiles([
    '.agents/skills/project-new/SKILL.md',
    '.agents/skills/vitest-tips/references/notes.md',
    '.agents/skills/vector-tools/SKILL.md',
    '.agents/skills/veri/SKILL.md',
    '.agents/skills/verify-extra/SKILL.md',
    '.lefthook/pre-push/check.sh',
  ]);

  const report = await ctx.readReport();

  expect(report.unmapped).toStrictEqual([]);

  expect(report.features.map((feature) => feature.changed)).toStrictEqual(
    report.features.map(() => false),
  );
});

test('it uploads the evidence of the local target and keeps the demo target local', () => {
  const registry = createWringerRegistry();

  expect(
    [...registry.targets.entries()].map(([name, target]) => [name, target.evidence ?? 'local']),
  ).toStrictEqual([
    ['local', 'upload'],
    ['demo', 'local'],
  ]);
});

test('it keeps the evidence of every shop registry target local and registers no uploader', () => {
  const registry = createShopRegistry();

  expect({
    evidence: [...registry.targets.values()].map((target) => target.evidence ?? 'local'),
    uploader: registry.hooks.upload,
  }).toStrictEqual({ evidence: ['local', 'local'], uploader: undefined });
});

test('it needs neither upload variable for a command that never uploads', async () => {
  const ctx = await setupTest();

  updateEnv('CLOUD_FILES_URL', undefined);
  updateEnv('CLOUD_FILES_TOKEN', undefined);

  const result = await ctx.dispatch(
    ctx.registry,
    ['report'],
    {},
    { ...ctx.session, target: 'local' },
  );

  expect(result.envelope.ok).toBeTrue();
});
