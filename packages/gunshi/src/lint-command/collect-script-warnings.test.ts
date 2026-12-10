import { expect, test } from 'bun:test';
import { collectScriptWarnings } from './collect-script-warnings.ts';

test('it returns nothing for a wringer block of 8 lines, a comment and a blank line among them', () => {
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
    '```',
    '',
    '- Read the timer with `timer read`.',
  ].join('\n');

  expect(collectScriptWarnings(text, [])).toStrictEqual([]);
});

test('it warns of a wringer block of more than 8 lines, at the line of its fence', () => {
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

  expect(collectScriptWarnings(text, [])).toStrictEqual([
    {
      line: 2,
      problem:
        'The `wringer` block holds 9 lines, more than 8. Show how to drive the feature in fewer, and move a fixed run of steps with a result to check after each one to a test.',
    },
  ]);
});

test('it warns of a wringer block of one command and eight comment lines', () => {
  const text = [
    '```wringer',
    '# Fill the kettle.',
    '# Boil it.',
    '# Warm the pot.',
    '# Fill the pot.',
    '# Start the timer.',
    '# Read the timer.',
    '# Pour the pot.',
    '# Then read the cup:',
    'bun verify cup read',
    '```',
  ].join('\n');

  expect(collectScriptWarnings(text, [])).toStrictEqual([
    {
      line: 1,
      problem:
        'The `wringer` block holds 9 lines, more than 8. Show how to drive the feature in fewer, and move a fixed run of steps with a result to check after each one to a test.',
    },
  ]);
});

test.each([
  ['with its value as the next word', `bun verify cup read --expect-data '{"full":true}'`],
  ['with its value after =', 'bun verify cup read --expect-data={}'],
  ['in single quotes', "bun verify cup read '--expect-data={}'"],
  ['in double quotes', 'bun verify cup read "--expect-data" 1'],
])('it warns of a wringer line with --expect-data %s', (_case, line) => {
  const text = ['```wringer', line, '```'].join('\n');

  expect(collectScriptWarnings(text, [])).toStrictEqual([
    {
      line: 2,
      problem:
        'The line checks a value with `--expect-data`. Say in the map what a user sees, and move a check of an exact value to a test.',
    },
  ]);
});

test.each([
  [
    'with its value as the next word',
    `bun verify cup read --wait-ms 2000 --expect-data '{"full":true}'`,
  ],
  ['with its value after =', 'bun verify cup read --wait-ms=2000 --expect-data={}'],
])('it returns nothing for --expect-data on a line that waits %s', (_case, line) => {
  const text = ['```wringer', line, '```'].join('\n');

  expect(collectScriptWarnings(text, ['--wait-ms'])).toStrictEqual([]);
});

test('it warns of --expect-data on a line whose wait flag comes after --, as a positional value', () => {
  const text = ['```wringer', 'bun verify cup read --expect-data={} -- --wait-ms', '```'].join(
    '\n',
  );

  expect(collectScriptWarnings(text, ['--wait-ms'])).toStrictEqual([
    {
      line: 2,
      problem:
        'The line checks a value with `--expect-data`. Say in the map what a user sees, and move a check of an exact value to a test.',
    },
  ]);
});

test('it returns nothing for --expect-data inside a quoted value or a comment', () => {
  const text = [
    '```wringer',
    "bun verify done --checked 'Read the cup with no --expect-data flag.'",
    '# --expect-data belongs in a test.',
    '```',
  ].join('\n');

  expect(collectScriptWarnings(text, [])).toStrictEqual([]);
});

test('it warns once of a numbered list, at its first item', () => {
  const text = ['# brew', '', '1. Fill the kettle.', '2. Boil it.', '', '1) Pour.'].join('\n');

  expect(collectScriptWarnings(text, [])).toStrictEqual([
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

  expect(collectScriptWarnings(text, [])).toStrictEqual([]);
});
