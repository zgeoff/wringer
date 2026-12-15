import { expect, test } from 'bun:test';
import { pickLeadingCommandPath } from './pick-leading-command-path.ts';

test.each([
  { argv: ['status', '--help=false'], path: ['status'] },
  { argv: ['action', 'greet', '--name', 'Ines'], path: ['action', 'greet'] },
  { argv: ['action', '--help=false'], path: ['action'] },
  { argv: ['status', 'action'], path: ['status'] },
  { argv: ['--help=false', 'status'], path: [] },
  { argv: ['teleport'], path: [] },
])('it picks $path from $argv', (row) => {
  expect(pickLeadingCommandPath(row.argv, ['status', 'action greet', 'action wave'])).toStrictEqual(
    row.path,
  );
});
