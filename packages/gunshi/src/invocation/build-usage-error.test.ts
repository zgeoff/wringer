import { expect, test } from 'bun:test';
import { buildUsageError } from './build-usage-error.ts';

test('it words the message of one issue as that issue, with its flag', () => {
  const error = buildUsageError(
    [{ flag: '--shelf', path: ['rows', 0], message: 'Give it a number.' }],
    'Run `shop label --help` to see its arguments.',
  );

  expect({
    code: error.code,
    message: error.message,
    hint: error.hint,
    issues: error.issues,
  }).toStrictEqual({
    code: 'usage',
    message: '--shelf at rows.0: Give it a number.',
    hint: 'Run `shop label --help` to see its arguments.',
    issues: [{ flag: '--shelf', path: ['rows', 0], message: 'Give it a number.' }],
  });
});

test('it counts the issues in the message of several, and gives no hint it was not given', () => {
  const error = buildUsageError([
    { flag: '--shelf', message: 'Give it a value.' },
    { positional: 'item', message: 'Give this positional argument, as a word with no flag.' },
  ]);

  expect({ message: error.message, hint: error.hint, issues: error.issues }).toStrictEqual({
    message: 'The command line has 2 problems.',
    hint: undefined,
    issues: [
      { flag: '--shelf', message: 'Give it a value.' },
      { positional: 'item', message: 'Give this positional argument, as a word with no flag.' },
    ],
  });
});
