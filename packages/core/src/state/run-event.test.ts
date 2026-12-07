import { expect, test } from 'bun:test';
import { runEventSchema } from './run-event.ts';

test('it refuses a run-started event that holds a fingerprint', () => {
  const result = runEventSchema.safeParse({
    type: 'run-started',
    at: '2026-11-04T10:00:00.000Z',
    target: 'local',
    mode: 'launch',
    fingerprint: 'empty',
  });

  expect(result.success).toBe(false);
});

test('it parses a revision-read event and refuses a branch name as the revision', () => {
  const at = '2026-11-04T10:00:00.500Z';

  expect([
    runEventSchema.safeParse({ type: 'revision-read', at, revision: '5e1d0a7' }).success,
    runEventSchema.safeParse({ type: 'revision-read', at, revision: 'main' }).success,
  ]).toStrictEqual([true, false]);
});
