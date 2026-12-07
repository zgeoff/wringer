import { expect, test } from 'bun:test';
import { pickPercentile } from './pick-percentile.ts';

test.each([
  { percent: 50, expected: 30 },
  { percent: 95, expected: 50 },
  { percent: 20, expected: 10 },
  { percent: 0, expected: 10 },
  { percent: 100, expected: 50 },
])('it picks $expected as percentile $percent of five samples', (row) => {
  expect(pickPercentile([40, 10, 50, 30, 20], row.percent)).toBe(row.expected);
});

test('it picks the tenth of twenty samples as percentile 50', () => {
  const samples = Array.from({ length: 20 }, (_, index) => 20 - index);

  expect(pickPercentile(samples, 50)).toBe(10);
});

test('it picks the nineteenth of twenty samples as percentile 95', () => {
  const samples = Array.from({ length: 20 }, (_, index) => 20 - index);

  expect(pickPercentile(samples, 95)).toBe(19);
});

test('it throws for no samples', () => {
  expect(() => pickPercentile([], 50)).toThrow();
});
