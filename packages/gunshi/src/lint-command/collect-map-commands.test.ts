import { expect, test } from 'bun:test';
import { collectMapCommands } from './collect-map-commands.ts';

test('it collects each command of a wringer block with its words, and skips a blank line and a comment', () => {
  const text = [
    '# brew',
    '',
    '```wringer',
    '# Fill the kettle first.',
    'bun verify kettle fill',
    '',
    "  bun verify action brew --name 'Earl Grey'",
    '```',
  ].join('\n');

  expect(collectMapCommands([{ path: 'feature-brew.md', text }], ['bun', 'verify'])).toStrictEqual([
    {
      path: 'feature-brew.md',
      line: 5,
      text: 'bun verify kettle fill',
      ok: true,
      argv: ['kettle', 'fill'],
    },
    {
      path: 'feature-brew.md',
      line: 7,
      text: "bun verify action brew --name 'Earl Grey'",
      ok: true,
      argv: ['action', 'brew', '--name', 'Earl Grey'],
    },
  ]);
});

test('it collects nothing from a block of another language', () => {
  const text = ['```bash', 'bun verify kettle fill | cat', '```'].join('\n');

  expect(collectMapCommands([{ path: 'SKILL.md', text }], ['bun', 'verify'])).toStrictEqual([]);
});

test.each([
  ['a pipe', 'bun verify status | cat', 'The line holds a pipe.'],
  ['a variable', 'bun verify greet --name "$NAME"', 'The line holds a variable.'],
  ['a substitution', 'bun verify greet --name $(whoami)', 'The line holds a command substitution.'],
  ['an assignment before the command', 'NAME=Wren bun verify greet', 'The line sets a variable.'],
  ['a shell keyword', 'if true', 'The line does not start with `bun verify`.'],
  ['another program', 'grep placed log.txt', 'The line does not start with `bun verify`.'],
  ['a prompt', '$ bun verify up', 'The line does not start with `bun verify`.'],
])('it fails a line with %s', (_case, line, problem) => {
  const text = ['```wringer', line, '```'].join('\n');

  expect(collectMapCommands([{ path: 'feature-brew.md', text }], ['bun', 'verify'])).toStrictEqual([
    {
      path: 'feature-brew.md',
      line: 2,
      text: line,
      ok: false,
      problem: `${problem} Write each line of a \`wringer\` block as one whole \`bun verify\` command, and move a check that needs the shell to a test.`,
    },
  ]);
});
