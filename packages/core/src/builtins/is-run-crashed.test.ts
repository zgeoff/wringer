import { expect, test } from 'bun:test';
import { isRunCrashed } from './is-run-crashed.ts';

test.each([
  ['running', 'gone', true],
  ['running', 'answered', false],
  ['running', 'unknown', false],
  ['ended', 'gone', false],
  ['crashed', 'gone', false],
] as const)('it answers a %s run whose ping is %s with %p', (status, reach, crashed) => {
  expect(isRunCrashed(status, reach)).toBe(crashed);
});
