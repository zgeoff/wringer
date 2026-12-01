import { WringerError, collectDataMismatches } from '@wringer/core';
import type { Clock } from '@zgeoff/std';
import type { DbResult } from './db-result-schema.ts';

const pollEveryMs = 500;

// The wait ends this long before the command's deadline, so the command reports the last result.
const deadlineReserveMs = 2000;

export interface ExpectedDataWait {
  readonly expected: unknown;
  readonly waitMs: number;
}

export interface ExpectedDataWaitDependencies {
  readonly runQuery: () => Promise<DbResult>;
  readonly clock: Pick<Clock, 'sleep'>;
  readonly timeLeftMs: () => number;
}

// Runs the query at once, then again about every 500 ms, until its result matches. When the time
// runs out, it fails with the last result's differences, and keeps that result as the data.
export async function waitForExpectedData(
  wait: ExpectedDataWait,
  dependencies: ExpectedDataWaitDependencies,
): Promise<DbResult> {
  const startLeftMs = dependencies.timeLeftMs();

  const readBudgetMs = (): number =>
    Math.min(
      wait.waitMs - (startLeftMs - dependencies.timeLeftMs()),
      dependencies.timeLeftMs() - deadlineReserveMs,
    );

  let result = await dependencies.runQuery();

  let mismatches = collectDataMismatches(wait.expected, result);

  while (mismatches.length > 0 && readBudgetMs() >= pollEveryMs) {
    await dependencies.clock.sleep(pollEveryMs);

    result = await dependencies.runQuery();

    mismatches = collectDataMismatches(wait.expected, result);
  }

  if (mismatches.length > 0) {
    const seconds = ((startLeftMs - dependencies.timeLeftMs()) / 1000).toFixed(1);

    throw new WringerError('check-failed', {
      message: `The data still did not match --expect-data after ${seconds} s: ${mismatches.join('; ')}.`,
      hint: "Read the envelope's data for the last result.",
      data: result,
    });
  }

  return result;
}
