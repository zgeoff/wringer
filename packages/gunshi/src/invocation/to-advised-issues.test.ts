import { expect, test } from 'bun:test';
import { cli } from 'gunshi';
import { toAdvisedIssues } from './to-advised-issues.ts';

function setupTest() {
  return {
    // gunshi's own refusal of a command line, which only its parser builds.
    readRefusal: async (argv: readonly string[]): Promise<AggregateError | null> => {
      const refusals: Error[] = [];

      const parsing = cli(
        [...argv],
        {
          name: 'tilt',
          args: { degrees: { type: 'number' }, shelf: { type: 'string' } },
          run: () => 'tilted',
        },
        {
          usageSilent: true,
          renderValidationErrors: null,
          onErrorCommand: (_ctx, refusal) => {
            refusals.push(refusal);
          },
        },
      );

      await Promise.allSettled([parsing]);

      const [refusal] = refusals;

      return refusal instanceof AggregateError ? refusal : null;
    },
  };
}

test('it adds the joined form to the issue of a flag whose value starts with a dash', async () => {
  const ctx = setupTest();

  const refusal = await ctx.readRefusal(['--degrees', '-15']);

  const issues = toAdvisedIssues(
    [
      { flag: '--degrees', message: 'Give it a number.' },
      { flag: '--shelf', message: 'Give it once.' },
    ],
    refusal ?? undefined,
  );

  expect(issues).toStrictEqual([
    { flag: '--degrees', message: 'Give it a number. Write `--degrees=-15` to pass that value.' },
    { flag: '--shelf', message: 'Give it once.' },
  ]);
});

test('it leaves the issues as they are when gunshi suggests no joined form', async () => {
  const ctx = setupTest();

  const refusal = await ctx.readRefusal(['--degrees']);

  const issues = toAdvisedIssues(
    [{ flag: '--degrees', message: 'Give it a number.' }],
    refusal ?? undefined,
  );

  expect(issues).toStrictEqual([{ flag: '--degrees', message: 'Give it a number.' }]);
});

test('it leaves the issues as they are when gunshi refused nothing', () => {
  const issues = toAdvisedIssues([{ positional: 'item', message: 'Give it.' }], undefined);

  expect(issues).toStrictEqual([{ positional: 'item', message: 'Give it.' }]);
});
