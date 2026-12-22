import { expect, test } from 'bun:test';
import { toExactNumber } from './to-exact-number.ts';

test.each([
  { literal: '5', value: 5 },
  { literal: '-9007199254740991', value: -9_007_199_254_740_991 },
  { literal: '9007199254740993', value: '9007199254740993' },
  { literal: '1.10', value: 1.1 },
  { literal: '0.00', value: 0 },
  { literal: '0.30000000000000004', value: 0.1 + 0.2 },
  { literal: '1e-07', value: 1e-7 },
  { literal: '1.5e+300', value: 1.5e300 },
  { literal: '12345678901234567890.123', value: '12345678901234567890.123' },
  { literal: '-0.12345678901234567890', value: '-0.12345678901234567890' },
  { literal: '1e400', value: '1e400' },
])('it turns $literal into $value', (row) => {
  expect(toExactNumber(row.literal)).toBe(row.value);
});
