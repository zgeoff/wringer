import { expect, test } from 'bun:test';
import { findDataCheckFailure } from './find-data-check-failure.ts';

test('#findDataCheckFailure passes data that matches and holds the path', () => {
  const data = { rows: [{ count: 1 }] };

  expect(
    findDataCheckFailure(data, {
      expectData: { value: { rows: [{ count: 1 }] } },
      get: ['rows', 0],
    }),
  ).toBeNull();
});

test('#findDataCheckFailure passes data with no checks', () => {
  expect(findDataCheckFailure({ rows: [] }, {})).toBeNull();
});

test('#findDataCheckFailure fails a mismatch with check-failed, the differences and the data', () => {
  const data = { rows: [{ count: 0 }], rowCount: 1 };
  const failure = findDataCheckFailure(data, { expectData: { value: { rows: [{ count: 1 }] } } });

  expect({ code: failure?.code, message: failure?.message, data: failure?.data }).toStrictEqual({
    code: 'check-failed',
    message: 'The data does not match --expect-data: rows[0].count: expected 1, got 0.',
    data: { rows: [{ count: 0 }], rowCount: 1 },
  });
});

test('#findDataCheckFailure fails a path that holds no value with check-failed and the data', () => {
  const failure = findDataCheckFailure({ rows: [] }, { get: ['rows', 0, 'short_id'] });

  expect({ code: failure?.code, message: failure?.message, data: failure?.data }).toStrictEqual({
    code: 'check-failed',
    message: 'The data holds no value at `rows[0].short_id`.',
    data: { rows: [] },
  });
});
