import { expect, test } from 'bun:test';
import { createTestSession } from '@wringer/core/test-utils/create-test-session.ts';
import { updateEnv } from '@zgeoff/testing';
import { createShopRegistry } from './create-shop-registry.ts';
import { createWringerRegistry } from './create-wringer-registry.ts';

async function setupTest() {
  const registry = createWringerRegistry();

  const shop = await createTestSession({ wringer: registry });

  return { registry, session: shop.session, dispatch: shop.dispatch };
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

test('it names the wringer registry, and registers a feature for each driver and each part of the core and the CLI', () => {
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
      'runs',
      'verdicts',
      'cli',
      'lint',
      'guide',
    ],
  });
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
