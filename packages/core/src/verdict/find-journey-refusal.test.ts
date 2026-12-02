import { expect, test } from 'bun:test';
import { findJourneyRefusal } from './find-journey-refusal.ts';

test('it refuses a feature whose last journey run failed, naming the line and the reason', () => {
  const refusal = findJourneyRefusal(
    [
      {
        feature: 'checkout',
        status: 'failed',
        stop: { line: 14, reason: 'command', shell: 'bun verify action receipt' },
      },
    ],
    'checkout',
    'mf3k2a-7q1z',
  );

  expect(refusal).toMatchObject({
    code: 'check-failed',
    message:
      'The last `journey run` of checkout on run mf3k2a-7q1z failed: it stopped at line 14 of the feature file, on a failed command: `bun verify action receipt`.',
    hint: 'Fix the app or the journey, run `up --restart` and `doctor`, then run `journey run checkout` again. Or report checkout as not verified.',
  });
});

test('it names a timeout as the reason a journey stopped', () => {
  const refusal = findJourneyRefusal(
    [
      {
        feature: 'checkout',
        status: 'failed',
        stop: { line: 9, reason: 'timeout', shell: 'sleep 600' },
      },
    ],
    'checkout',
    'mf3k2a-7q1z',
  );

  expect(refusal?.message).toBe(
    'The last `journey run` of checkout on run mf3k2a-7q1z failed: it stopped at line 9 of the feature file, when its time ran out: `sleep 600`.',
  );
});

test.each([
  ['no journey run of the feature', []],
  [
    'a failed run followed by a passed one',
    [
      { feature: 'checkout', status: 'failed', stop: { line: 9, reason: 'command', shell: 'x' } },
      { feature: 'checkout', status: 'passed', stop: null },
    ],
  ],
  [
    "only another feature's failed run",
    [{ feature: 'search', status: 'failed', stop: { line: 9, reason: 'command', shell: 'x' } }],
  ],
  ['the data of a journey run that failed before it ran, such as a usage error', [null]],
])('it lets done go on with %s', (_case, results) => {
  expect(findJourneyRefusal(results, 'checkout', 'mf3k2a-7q1z')).toBeNull();
});
