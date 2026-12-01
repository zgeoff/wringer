import { expect, test } from 'bun:test';
import { setImmediate } from 'node:timers/promises';
import { createFakeClock, runClockUntil } from '@zgeoff/testing/clock';
import type { DbResult } from './db-result-schema.ts';
import { waitForExpectedData } from './wait-for-expected-data.ts';
import type { ExpectedDataWait } from './wait-for-expected-data.ts';

// Each query returns the next count in `counts`, then the last one again.
function setupTest(counts: readonly number[], deadlineMs = 120_000) {
  const clock = createFakeClock();
  let queries = 0;

  const runQuery = (): Promise<DbResult> => {
    const count = counts[Math.min(queries, counts.length - 1)] ?? 0;

    queries += 1;

    return Promise.resolve({ columns: ['count'], rows: [{ count }], rowCount: 1 });
  };

  return {
    clock,
    queries: () => queries,
    wait: async (wait: ExpectedDataWait) => {
      let settled = false;

      const work = (async () => {
        try {
          return await waitForExpectedData(wait, {
            runQuery,
            clock,
            timeLeftMs: () => deadlineMs - clock.now(),
          });
        } finally {
          settled = true;
        }
      })();

      // Handles a failure that lands while the clock runs; the caller still reads it from `work`.
      void Promise.allSettled([work]);

      // Lets the first query and the first sleep start, so the clock has a timer to step to.
      await setImmediate();
      await runClockUntil(clock, () => settled, { maxMs: 600_000 });

      return work;
    },
  };
}

test('it returns the first result at once when it matches', async () => {
  const ctx = setupTest([1]);

  const result = await ctx.wait({ expected: { rows: [{ count: 1 }] }, waitMs: 30_000 });

  expect({ result, queries: ctx.queries(), nowMs: ctx.clock.now() }).toStrictEqual({
    result: { columns: ['count'], rows: [{ count: 1 }], rowCount: 1 },
    queries: 1,
    nowMs: 0,
  });
});

test('it runs the query again every 500 ms until the result matches', async () => {
  const ctx = setupTest([0, 0, 1]);

  await ctx.wait({ expected: { rows: [{ count: 1 }] }, waitMs: 30_000 });

  expect({ queries: ctx.queries(), nowMs: ctx.clock.now() }).toStrictEqual({
    queries: 3,
    nowMs: 1000,
  });
});

test('it fails with the last differences and the last result once the wait runs out', () => {
  const ctx = setupTest([0]);

  expect(ctx.wait({ expected: { rows: [{ count: 1 }] }, waitMs: 2000 })).rejects.toMatchObject({
    code: 'check-failed',
    message:
      'The data still did not match --expect-data after 2.0 s: rows[0].count: expected 1, got 0.',
    data: { columns: ['count'], rows: [{ count: 0 }], rowCount: 1 },
  });
});

test('it stops 2 seconds before the command deadline', async () => {
  const ctx = setupTest([0], 3000);

  const [outcome] = await Promise.allSettled([
    ctx.wait({ expected: { rows: [{ count: 1 }] }, waitMs: 30_000 }),
  ]);

  expect({ status: outcome.status, nowMs: ctx.clock.now() }).toStrictEqual({
    status: 'rejected',
    nowMs: 1000,
  });
});
