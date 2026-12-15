import { expect, test } from 'bun:test';
import { findExpectDataRefusal } from './find-expect-data-refusal.ts';

test.each<{ name: string; rawArgs: unknown; hasExpectData: boolean }>([
  { name: 'the argument with --expect-data', rawArgs: { waitMs: 500 }, hasExpectData: true },
  { name: 'no such argument', rawArgs: { sql: 'select 1' }, hasExpectData: false },
  { name: 'an unset argument', rawArgs: { waitMs: undefined }, hasExpectData: false },
  { name: 'arguments that are not an object', rawArgs: null, hasExpectData: false },
])('#findExpectDataRefusal allows $name', (row) => {
  expect(
    findExpectDataRefusal({
      expectDataArgs: ['waitMs'],
      rawArgs: row.rawArgs,
      hasExpectData: row.hasExpectData,
    }),
  ).toBeNull();
});

test('#findExpectDataRefusal refuses the argument without --expect-data, by its flag', () => {
  const refusal = findExpectDataRefusal({
    expectDataArgs: ['waitMs'],
    rawArgs: { waitMs: 500 },
    hasExpectData: false,
  });

  expect({ code: refusal?.code, message: refusal?.message }).toStrictEqual({
    code: 'usage',
    message: '`--wait-ms` works only with `--expect-data`.',
  });

  expect(refusal?.issues).toStrictEqual([
    {
      flag: '--wait-ms',
      message:
        '`--wait-ms` works only with `--expect-data`. Add `--expect-data` with the JSON the data must match, or leave out `--wait-ms`.',
    },
  ]);
});
