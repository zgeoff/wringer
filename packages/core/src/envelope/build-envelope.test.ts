import { expect, test } from 'bun:test';
import { WringerError } from '../wringer-error.ts';
import { buildEnvelope } from './build-envelope.ts';

function setupTest() {
  return {
    buildFailure: (error: WringerError) =>
      buildEnvelope({
        command: 'label',
        target: null,
        instance: null,
        feature: null,
        sha: null,
        durationMs: 0,
        data: null,
        evidence: [],
        cursors: {},
        truncatedPath: null,
        error,
        warnings: [],
      }).error,
  };
}

test('it gives the error of a failure its code, message and hint, and no issues', () => {
  const ctx = setupTest();

  const error = ctx.buildFailure(
    new WringerError('not-running', { message: 'No run.', hint: 'Run `up` first.' }),
  );

  expect(error).toStrictEqual({ code: 'not-running', message: 'No run.', hint: 'Run `up` first.' });
});

test('it gives the error of a usage failure each of its issues', () => {
  const ctx = setupTest();

  const error = ctx.buildFailure(
    new WringerError('usage', {
      message: 'The command line has 2 problems.',
      issues: [
        { flag: '--shelf', message: 'Give it a value.' },
        { positional: 'item', path: ['rows', 0], message: 'Give a number.' },
      ],
    }),
  );

  expect(error).toStrictEqual({
    code: 'usage',
    message: 'The command line has 2 problems.',
    hint: null,
    issues: [
      { flag: '--shelf', message: 'Give it a value.' },
      { positional: 'item', path: ['rows', 0], message: 'Give a number.' },
    ],
  });
});
