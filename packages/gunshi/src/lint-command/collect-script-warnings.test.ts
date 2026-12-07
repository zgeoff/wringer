import { expect, test } from 'bun:test';
import { collectScriptWarnings } from './collect-script-warnings.ts';

test('it returns nothing for a wringer block of 8 commands, with comments and blank lines between them', () => {
  const text = [
    '```wringer',
    '# Fill, then brew.',
    'bun verify kettle fill',
    '',
    'bun verify kettle boil',
    'bun verify pot warm',
    'bun verify pot fill',
    'bun verify timer start',
    'bun verify timer read',
    'bun verify pot pour',
    'bun verify cup read',
    '```',
    '',
    '- Read the timer with `timer read`.',
  ].join('\n');

  expect(collectScriptWarnings(text)).toStrictEqual([]);
});

test('it warns of a wringer block of more than 8 commands, at the line of its fence', () => {
  const text = [
    '# brew',
    '```wringer',
    'bun verify kettle fill',
    'bun verify kettle boil',
    'bun verify pot warm',
    'bun verify pot fill',
    'bun verify timer start',
    'bun verify timer read',
    'bun verify pot pour',
    'bun verify cup read',
    'bun verify cup wash',
    '```',
  ].join('\n');

  expect(collectScriptWarnings(text)).toStrictEqual([
    {
      line: 2,
      problem:
        'The `wringer` block holds 9 commands, more than 8. Show how to drive the feature in fewer, and move a fixed run of steps with a result to check after each one to a test.',
    },
  ]);
});

test('it warns of a wringer line with --expect-data', () => {
  const text = ['```wringer', `bun verify cup read --expect-data '{"full":true}'`, '```'].join(
    '\n',
  );

  expect(collectScriptWarnings(text)).toStrictEqual([
    {
      line: 2,
      problem:
        'The line checks a value with `--expect-data`. Say in the map what a user sees, and move a check of an exact value to a test.',
    },
  ]);
});

test('it warns once of a numbered list, at its first item', () => {
  const text = ['# brew', '', '1. Fill the kettle.', '2. Boil it.', '', '1) Pour.'].join('\n');

  expect(collectScriptWarnings(text)).toStrictEqual([
    {
      line: 3,
      problem:
        'The file has a numbered list. Keep it when it says in order how a user reaches something. Move steps with a result to check after each one to a test.',
    },
  ]);
});

test('it reads a numbered line and --expect-data inside a block of another language as text', () => {
  const text = [
    '```text',
    '1. Fill the kettle.',
    'bun verify cup read --expect-data 1',
    '```',
  ].join('\n');

  expect(collectScriptWarnings(text)).toStrictEqual([]);
});
