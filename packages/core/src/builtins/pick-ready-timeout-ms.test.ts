import { expect, test } from 'bun:test';
import { local } from '../host/local.ts';
import type { TargetDefinition } from '../types.ts';
import { pickReadyTimeoutMs } from './pick-ready-timeout-ms.ts';

test.each([
  { name: 'a launch target that sets none', readyTimeoutMs: undefined, expected: 120_000 },
  { name: 'a launch target that sets 300 000', readyTimeoutMs: 300_000, expected: 300_000 },
])('it waits $expected ms for $name, with no caller deadline', (row) => {
  const target: TargetDefinition = {
    mode: 'launch',
    access: 'read-write',
    host: local(),
    readyTimeoutMs: row.readyTimeoutMs,
    launch: () => ({ command: ['true'], ready: () => null }),
  };

  expect(pickReadyTimeoutMs({ target, sessionTimeoutMs: undefined })).toBe(row.expected);
});

test('it waits 120 000 ms for an attach target, with no caller deadline', () => {
  const target: TargetDefinition = { mode: 'attach', access: 'read-only', host: local() };

  expect(pickReadyTimeoutMs({ target, sessionTimeoutMs: undefined })).toBe(120_000);
});

test.each([
  { name: 'longer', sessionTimeoutMs: 600_000 },
  { name: 'shorter', sessionTimeoutMs: 4000 },
])('it waits as long as a caller deadline $name than the target sets', (row) => {
  const target: TargetDefinition = {
    mode: 'launch',
    access: 'read-write',
    host: local(),
    readyTimeoutMs: 300_000,
    launch: () => ({ command: ['true'], ready: () => null }),
  };

  expect(pickReadyTimeoutMs({ target, sessionTimeoutMs: row.sessionTimeoutMs })).toBe(
    row.sessionTimeoutMs,
  );
});

test('it waits at most 2 147 483 647 ms, the longest timer delay', () => {
  const target: TargetDefinition = {
    mode: 'launch',
    access: 'read-write',
    host: local(),
    launch: () => ({ command: ['true'], ready: () => null }),
  };

  expect(pickReadyTimeoutMs({ target, sessionTimeoutMs: 2 ** 40 })).toBe(2_147_483_647);
});
