import { expect, test } from 'bun:test';
import { buildJourneyScript } from './build-journey-script.ts';

test('it keeps each line of a Journey bash block at its file line and blanks every other line', () => {
  const text = [
    '# kettle',
    '',
    '## Journey',
    '',
    '```bash',
    'bun verify use --feature kettle',
    'TEMP=$(bun verify kettle read --get celsius)',
    '```',
    '',
    '```text',
    'not a command',
    '```',
    '',
    '## End state',
    '',
    '```bash',
    'bun verify kettle read',
    '```',
  ].join('\n');

  expect(buildJourneyScript(text).lines).toStrictEqual([
    '',
    '',
    '',
    '',
    '',
    'bun verify use --feature kettle',
    'TEMP=$(bun verify kettle read --get celsius)',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
  ]);
});

test('it keeps an indented block of a numbered step, and gives each step its lines and prose', () => {
  const text = [
    '## Journey',
    '',
    '1. Fill the kettle:',
    '',
    '   ```bash',
    '   bun verify use --feature kettle',
    '   ```',
    '',
    '2. Boil it:',
    '',
    '   ```bash',
    '   bun verify kettle boil --expect-data \'{"celsius":100}\'',
    '   ```',
    '',
    '   Expect: the lid stays shut.',
    '',
    '## End state',
    '',
    '- The water is hot.',
  ].join('\n');

  const script = buildJourneyScript(text);

  expect({
    line6: script.lines[5],
    line12: script.lines[11],
    steps: script.steps,
    endState: script.endState,
  }).toStrictEqual({
    line6: 'bun verify use --feature kettle',
    line12: 'bun verify kettle boil --expect-data \'{"celsius":100}\'',
    steps: [
      { number: 1, startLine: 3, endLine: 8, prose: '1. Fill the kettle:' },
      {
        number: 2,
        startLine: 9,
        endLine: 16,
        prose: '2. Boil it:\nExpect: the lid stays shut.',
      },
    ],
    endState: '- The water is hot.',
  });
});

test("it strips each line of a block by its fence's indent, so a heredoc ends at its delimiter", () => {
  const text = [
    '## Journey',
    '',
    '1. Write a note:',
    '',
    '   ```bash',
    '   cat <<EOF',
    '     indented text',
    ' EOF',
    '   EOF',
    '   bun verify kettle read',
    '   ```',
  ].join('\n');

  expect(buildJourneyScript(text).lines).toStrictEqual([
    '',
    '',
    '',
    '',
    '',
    'cat <<EOF',
    '  indented text',
    'EOF',
    'EOF',
    'bun verify kettle read',
    '',
  ]);
});

test('it keeps a tilde block open past a backtick fence inside it', () => {
  const text = ['## Journey', '', '~~~bash', '```', 'echo inside', '~~~'].join('\n');

  expect(buildJourneyScript(text).lines).toStrictEqual(['', '', '', '```', 'echo inside', '']);
});

test('it returns no steps for a journey with no numbered items', () => {
  const text = ['## Journey', '', '```bash', 'bun verify use --feature kettle', '```'].join('\n');

  expect(buildJourneyScript(text).steps).toStrictEqual([]);
});
