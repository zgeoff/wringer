import { expect, test } from 'bun:test';
import { pickJourneyOutcome } from './pick-journey-outcome.ts';

test('it picks the outcome of a journey run of the feature', () => {
  const result = { feature: 'checkout', status: 'passed', stop: null, commands: [] } as const;

  expect(pickJourneyOutcome(result, 'checkout')).toStrictEqual(result);
});

test.each([
  ['a journey run of another feature', { feature: 'search', status: 'passed', stop: null }],
  ['the data of a usage error', null],
])('it picks nothing from %s', (_case, result) => {
  expect(pickJourneyOutcome(result, 'checkout')).toBeNull();
});
