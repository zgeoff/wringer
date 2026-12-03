import { WringerError, collectDataMismatches } from '@wringer/core';
import type { Clock } from '@zgeoff/std';
import type { DbResult } from './db-result-schema.ts';

const pollEveryMs = 500;

// A retry ends this long before the command's deadline, so the command reports the last result.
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

// Runs the query at once, then again about every 500 ms, until its result matches. A first query
// that outlasts the wait or the command's deadline fails with a timeout; a later one is dropped. A
// last result that still differs fails dispatch's own check.
export async function waitForExpectedData(
  wait: ExpectedDataWait,
  dependencies: ExpectedDataWaitDependencies,
): Promise<DbResult> {
  const startLeftMs = dependencies.timeLeftMs();
  const reserveLeftMs = (): number => dependencies.timeLeftMs() - deadlineReserveMs;

  const readBudgetMs = (): number =>
    Math.min(wait.waitMs - (startLeftMs - dependencies.timeLeftMs()), reserveLeftMs());

  const first = await raceQuery(dependencies, Math.min(wait.waitMs, startLeftMs));

  if (first === null) {
    throw new WringerError('timeout', {
      message: 'The query did not finish within `--wait-ms` and the command deadline.',
    });
  }

  let result = first;

  while (!isMatch(wait.expected, result) && readBudgetMs() > pollEveryMs) {
    await dependencies.clock.sleep(pollEveryMs);

    const next = await raceQuery(dependencies, readBudgetMs());

    if (next === null) {
      break;
    }

    result = next;
  }

  return result;
}

async function raceQuery(
  dependencies: ExpectedDataWaitDependencies,
  budgetMs: number,
): Promise<DbResult | null> {
  if (budgetMs <= 0) {
    return null;
  }

  const cancel = new AbortController();

  const expire = async (): Promise<null> => {
    await dependencies.clock.sleep(budgetMs, cancel.signal);

    return null;
  };

  try {
    return await Promise.race([dependencies.runQuery(), expire()]);
  } finally {
    cancel.abort();
  }
}

function isMatch(expected: unknown, result: DbResult): boolean {
  return collectDataMismatches(expected, result, (text) => text).length === 0;
}
