import { expect, test } from 'bun:test';
import invariant from 'tiny-invariant';
import { z } from 'zod';
import { local } from '../host/local.ts';
import { createWringer } from '../registry/create-wringer.ts';
import { pickCommandTimeoutMs } from './pick-command-timeout-ms.ts';

function setupTest() {
  const wringer = createWringer({ name: 'shop' })
    .target('local', {
      mode: 'launch',
      access: 'read-write',
      host: local(),
      readyTimeoutMs: 300_000,
      launch: () => ({ command: ['true'], ready: () => null }),
    })
    .target('plain', {
      mode: 'launch',
      access: 'read-write',
      host: local(),
      launch: () => ({ command: ['true'], ready: () => null }),
    })
    .command({
      path: ['stock'],
      summary: 'Count the stock',
      args: z.strictObject({}),
      data: z.strictObject({}),
      timeoutMs: 45_000,
      run: () => Promise.resolve({}),
    })
    .command({
      path: ['price'],
      summary: 'Read a price',
      args: z.strictObject({}),
      data: z.strictObject({}),
      run: () => Promise.resolve({}),
    })
    .build();

  return {
    pick: (path: string, targetName: string, sessionTimeoutMs: number | undefined) => {
      const command = wringer.commands.get(path);
      const target = wringer.targets.get(targetName);

      invariant(command !== undefined && target !== undefined, 'The registry lacks the entry.');

      return pickCommandTimeoutMs(command, target, sessionTimeoutMs);
    },
  };
}

test.each([
  {
    name: "the caller's deadline over the target's",
    path: 'up',
    target: 'local',
    session: 5000,
    expected: 5000,
  },
  {
    name: "the target's ready wait and 10 s for up",
    path: 'up',
    target: 'local',
    session: undefined,
    expected: 310_000,
  },
  {
    name: 'the default ready wait and 10 s for up on a target that sets none',
    path: 'up',
    target: 'plain',
    session: undefined,
    expected: 130_000,
  },
  {
    name: "a command's own deadline",
    path: 'stock',
    target: 'local',
    session: undefined,
    expected: 45_000,
  },
  {
    name: 'the default for a command that sets none',
    path: 'price',
    target: 'local',
    session: undefined,
    expected: 120_000,
  },
])('it picks $name', (row) => {
  const ctx = setupTest();

  expect(ctx.pick(row.path, row.target, row.session)).toBe(row.expected);
});
