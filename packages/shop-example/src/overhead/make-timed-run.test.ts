import { expect, test } from 'bun:test';
import { makeTimedRun } from './make-timed-run.ts';

test('it returns the result of the run and reports the time the run took', async () => {
  const times: number[] = [];

  const run = makeTimedRun(
    (orders: number) => Promise.resolve(orders + 1),
    (elapsedMs) => {
      times.push(elapsedMs);
    },
  );

  const result = await run(2);

  expect({ result, times }).toStrictEqual({ result: 3, times: [expect.toBeWithin(0, 1000)] });
});

test('it reports the time of a run that fails, and rejects with the failure of the run', async () => {
  const times: number[] = [];

  const run = makeTimedRun(
    () => Promise.reject(new Error('The app refused the order.')),
    (elapsedMs) => {
      times.push(elapsedMs);
    },
  );

  const [outcome] = await Promise.allSettled([run()]);

  expect({ outcome, times }).toStrictEqual({
    outcome: { status: 'rejected', reason: new Error('The app refused the order.') },
    times: [expect.toBeWithin(0, 1000)],
  });
});
