import { expect, test } from 'bun:test';
import { findDataValue } from './find-data-value.ts';

test.each<{ name: string; path: (string | number)[]; value: unknown }>([
  { name: 'a nested string', path: ['rows', 0, 'short_id'], value: 'n9a' },
  { name: 'a null', path: ['rows', 1, 'short_id'], value: null },
  { name: 'an array', path: ['columns'], value: ['short_id'] },
  { name: 'a key the object lacks', path: ['rows', 0, 'title'], value: undefined },
  { name: 'an index past the end', path: ['rows', 2], value: undefined },
  { name: 'an index into an object', path: ['rowCount', 0], value: undefined },
  { name: 'a key of an array', path: ['columns', 'length'], value: undefined },
  { name: 'an inherited key', path: ['constructor'], value: undefined },
])('#findDataValue returns $value for $name', (row) => {
  const data = {
    columns: ['short_id'],
    rows: [{ short_id: 'n9a' }, { short_id: null }],
    rowCount: 2,
  };

  expect(findDataValue(data, row.path)).toStrictEqual(row.value);
});
