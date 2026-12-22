import { expect, test } from 'bun:test';
import { createShopWringer } from '../test-utils/create-shop-wringer.ts';
import type { CollectedSecret } from '../types.ts';
import { makeLearnedSecretCollector } from './make-learned-secret-collector.ts';

function setupTest() {
  const collected: CollectedSecret[] = [];

  return {
    collected,
    collect: makeLearnedSecretCollector(createShopWringer(), (secret) => {
      collected.push(secret);
    }),
  };
}

test('it hands on a value that no name of the registry holds', () => {
  const ctx = setupTest();

  ctx.collect({ name: 'session', value: 'planted-session-value' });

  expect(ctx.collected).toStrictEqual([{ name: 'session', value: 'planted-session-value' }]);
});

test.each([
  { name: 'a feature', value: 'checkout' },
  { name: 'a target', value: 'local' },
  { name: 'part of a command', value: 'publish' },
  { name: 'part of the state folder', value: 'wringer' },
  { name: 'part of its own placeholder', value: 'session' },
  { name: 'part of every placeholder', value: 'redacted' },
])('it drops a value that is $name', (row) => {
  const ctx = setupTest();

  ctx.collect({ name: 'session', value: row.value });

  expect(ctx.collected).toStrictEqual([]);
});
