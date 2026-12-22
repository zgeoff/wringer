import { expect, test } from 'bun:test';
import { parseContentEncoding } from './parse-content-encoding.ts';

test.each([
  { header: null, expected: [] },
  { header: '', expected: [] },
  { header: 'identity', expected: [] },
  { header: 'gzip', expected: ['gzip'] },
  { header: 'X-GZip', expected: ['gzip'] },
  { header: 'deflate', expected: ['deflate'] },
  { header: 'zstd , identity,BR', expected: ['zstd', 'br'] },
  { header: 'compress', expected: [] },
  { header: 'gzip, compress', expected: [] },
])('it reads $header as $expected', (row) => {
  expect(parseContentEncoding(row.header)).toStrictEqual(row.expected);
});
