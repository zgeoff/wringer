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

  expect(pickReadyTimeoutMs({ target, sessionTimeoutMs: undefined, leftMs: 130_000 })).toBe(
    row.expected,
  );
});

test('it waits 120 000 ms for an attach target, with no caller deadline', () => {
  const target: TargetDefinition = { mode: 'attach', access: 'read-only', host: local() };

  expect(pickReadyTimeoutMs({ target, sessionTimeoutMs: undefined, leftMs: 130_000 })).toBe(
    120_000,
  );
});

test.each([
  { name: 'longer', leftMs: 590_000 },
  { name: 'shorter', leftMs: 4000 },
])('it waits until a caller deadline $name than the target sets', (row) => {
  const target: TargetDefinition = {
    mode: 'launch',
    access: 'read-write',
    host: local(),
    readyTimeoutMs: 300_000,
    launch: () => ({ command: ['true'], ready: () => null }),
  };

  expect(pickReadyTimeoutMs({ target, sessionTimeoutMs: 600_000, leftMs: row.leftMs })).toBe(
    row.leftMs,
  );
});

test('it waits 1 ms once the caller deadline has passed', () => {
  const target: TargetDefinition = {
    mode: 'launch',
    access: 'read-write',
    host: local(),
    launch: () => ({ command: ['true'], ready: () => null }),
  };

  expect(pickReadyTimeoutMs({ target, sessionTimeoutMs: 1000, leftMs: -20 })).toBe(1);
});
