import { expect, test } from 'bun:test';
import { setImmediate } from 'node:timers/promises';
import { createFakeClock, runClockUntil } from '@zgeoff/testing/clock';
import type { DbResult } from './db-result-schema.ts';
import { waitForExpectedData } from './wait-for-expected-data.ts';
import type { ExpectedDataWait } from './wait-for-expected-data.ts';

interface PlannedQuery {
  readonly count: number;

  // How long the query takes on the fake clock.
  readonly delayMs?: number;
}

// Each query answers as the next plan in `queries`, then as the last one again.
function setupTest(queries: readonly PlannedQuery[], deadlineMs = 120_000) {
  const clock = createFakeClock();
  let ran = 0;

  const runQuery = async (): Promise<DbResult> => {
    const plan = queries[Math.min(ran, queries.length - 1)] ?? { count: 0 };

    ran += 1;

    if (plan.delayMs !== undefined) {
      await clock.sleep(plan.delayMs);
    }

    return { columns: ['count'], rows: [{ count: plan.count }], rowCount: 1 };
  };

  return {
    clock,
    queries: () => ran,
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
  const ctx = setupTest([{ count: 1 }]);

  const result = await ctx.wait({ expected: { rows: [{ count: 1 }] }, waitMs: 30_000 });

  expect({ result, queries: ctx.queries(), nowMs: ctx.clock.now() }).toStrictEqual({
    result: { columns: ['count'], rows: [{ count: 1 }], rowCount: 1 },
    queries: 1,
    nowMs: 0,
  });
});

test('it runs the query again every 500 ms until the result matches', async () => {
  const ctx = setupTest([{ count: 0 }, { count: 0 }, { count: 1 }]);

  const result = await ctx.wait({ expected: { rows: [{ count: 1 }] }, waitMs: 30_000 });

  expect({ count: result.rows[0], queries: ctx.queries(), nowMs: ctx.clock.now() }).toStrictEqual({
    count: { count: 1 },
    queries: 3,
    nowMs: 1000,
  });
});

test('it returns the last result that differs once the wait runs out', async () => {
  const ctx = setupTest([{ count: 0 }]);

  const result = await ctx.wait({ expected: { rows: [{ count: 1 }] }, waitMs: 2000 });

  expect({ result, nowMs: ctx.clock.now() }).toStrictEqual({
    result: { columns: ['count'], rows: [{ count: 0 }], rowCount: 1 },
    nowMs: 1500,
  });
});

test('it drops a query that finishes after the wait ends, even when it would match', async () => {
  const ctx = setupTest([{ count: 0 }, { count: 1, delayMs: 1300 }]);

  const result = await ctx.wait({ expected: { rows: [{ count: 1 }] }, waitMs: 600 });

  expect({ count: result.rows[0], nowMs: ctx.clock.now() }).toStrictEqual({
    count: { count: 0 },
    nowMs: 600,
  });
});

test('it stops 2 seconds before the command deadline, a slow query included', async () => {
  const ctx = setupTest([{ count: 0 }, { count: 1, delayMs: 1300 }], 3000);

  const result = await ctx.wait({ expected: { rows: [{ count: 1 }] }, waitMs: 30_000 });

  expect({ count: result.rows[0], nowMs: ctx.clock.now() }).toStrictEqual({
    count: { count: 0 },
    nowMs: 1000,
  });
});

test('it runs the first query with less time left than the deadline reserve', async () => {
  const ctx = setupTest([{ count: 1 }], 1500);

  const result = await ctx.wait({ expected: { rows: [{ count: 1 }] }, waitMs: 30_000 });

  expect({ count: result.rows[0], queries: ctx.queries() }).toStrictEqual({
    count: { count: 1 },
    queries: 1,
  });
});

test('it fails with a timeout when the first query outlasts the wait, even when it would match', async () => {
  const ctx = setupTest([{ count: 1, delayMs: 900 }]);

  const [outcome] = await Promise.allSettled([
    ctx.wait({ expected: { rows: [{ count: 1 }] }, waitMs: 600 }),
  ]);

  expect(outcome).toMatchObject({ status: 'rejected', reason: { code: 'timeout' } });
});

test('it fails with a timeout when the first query runs past the command deadline', async () => {
  const ctx = setupTest([{ count: 1, delayMs: 7000 }], 6000);

  const [outcome] = await Promise.allSettled([
    ctx.wait({ expected: { rows: [{ count: 1 }] }, waitMs: 30_000 }),
  ]);

  expect(outcome).toMatchObject({ status: 'rejected', reason: { code: 'timeout' } });
});
