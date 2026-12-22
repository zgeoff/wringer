import { expect, test } from 'bun:test';
import { parseArgs } from 'gunshi';
import { pickOutputMode } from './pick-output-mode.ts';

test.each([
  { name: 'json with no format flag', argv: ['status'], mode: 'json' },
  { name: 'human for --human', argv: ['--human'], mode: 'human' },
  { name: 'human for --human=true', argv: ['status', '--human=true'], mode: 'human' },
  { name: 'brief for --brief', argv: ['status', '--brief'], mode: 'brief' },
  { name: 'the last of --brief and --human', argv: ['--brief', '--human'], mode: 'human' },
  { name: 'the last of --human and --brief', argv: ['--human', '--brief'], mode: 'brief' },
  { name: 'json for --brief=false', argv: ['--brief=false'], mode: 'json' },
  { name: 'json for --no-brief', argv: ['status', '--no-brief'], mode: 'json' },
  { name: 'human for --human and --no-brief', argv: ['--human', '--no-brief'], mode: 'human' },
  { name: 'brief for --no-human and --brief', argv: ['--no-human', '--brief'], mode: 'brief' },
  { name: "json for a command's own --json", argv: ['request', '--json'], mode: 'json' },
  { name: 'json for --brief after `--`', argv: ['exec', '--', 'tool', '--brief'], mode: 'json' },
  { name: 'json for --human after `--`', argv: ['exec', '--', 'tool', '--human'], mode: 'json' },
] as const)('it picks $name', (row) => {
  expect(pickOutputMode(parseArgs([...row.argv]))).toBe(row.mode);
});
