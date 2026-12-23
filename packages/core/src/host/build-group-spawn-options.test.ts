import { expect, test } from 'bun:test';
import { buildGroupSpawnOptions } from './build-group-spawn-options.ts';

test.each([
  ['linux', true],
  ['darwin', true],
  ['win32', false],
] as const)('it sets detached on %s to %p', (platform, detached) => {
  expect(buildGroupSpawnOptions(platform)).toStrictEqual({ detached, windowsHide: true });
});
