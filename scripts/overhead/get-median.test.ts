import { expect, test } from 'bun:test';
import { getMedian } from './get-median.ts';

test.each([
  { samples: [40, 10, 50, 30, 20], expected: 30 },
  { samples: [40, 10, 30, 20], expected: 25 },
  { samples: [7], expected: 7 },
  { samples: [3, 9], expected: 6 },
])('it gives $expected as the median of $samples', (row) => {
  expect(getMedian(row.samples)).toBe(row.expected);
});

test('it gives 10.5 as the median of the samples 1 to 20', () => {
  const samples = Array.from({ length: 20 }, (_, index) => 20 - index);

  expect(getMedian(samples)).toBe(10.5);
});

test('it throws for no samples', () => {
  expect(() => getMedian([])).toThrow();
});
