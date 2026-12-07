import { expect, test } from 'bun:test';
import { findShellSyntax } from './find-shell-syntax.ts';

test.each([
  ['a pipe', 'bun verify status | cat', 'a pipe'],
  ['a variable', 'bun verify greet --name $NAME', 'a variable'],
  ['a variable in double quotes', 'bun verify greet --name "$NAME"', 'a variable'],
  ['a substitution', 'bun verify greet --name $(whoami)', 'a command substitution'],
  ['a backtick substitution', 'bun verify greet --name `whoami`', 'a command substitution'],
  ['a backtick in double quotes', 'bun verify greet --name "`whoami`"', 'a command substitution'],
  ['a second command after &&', 'bun verify up && bun verify doctor', 'the operator `&`'],
  ['a second command after ;', 'bun verify up; bun verify doctor', 'the operator `;`'],
  ['a redirect to a file', 'bun verify report > report.md', 'a redirect'],
  ['a placeholder outside quotes', 'bun verify guide <topic>', 'a redirect'],
  ['a subshell', '(bun verify up)', 'a subshell'],
  ['a comment after the command', 'bun verify up # start', 'a comment after the command'],
  ['a line that goes on', 'bun verify greet \\', 'a backslash that joins it to the next line'],
  ['a quote left open', "bun verify greet --name O'Brien", 'an unclosed quote'],
])('it finds %s', (_case, line, expected) => {
  expect(findShellSyntax(line)).toBe(expected);
});

test.each([
  ['a plain command', 'bun verify browser goto /'],
  ['shell characters in single quotes', "bun verify db query 'select $1 | (a) > `b`; #c'"],
  ['an operator in double quotes', 'bun verify greet --name "a | b > c; (d) #e"'],
  ['an escaped dollar in double quotes', String.raw`bun verify greet --name "\$5"`],
  ['a # inside a word', 'bun verify browser goto /#top'],
  ['an escaped space', String.raw`bun verify greet --name Wren\ Hale`],
])('it returns null for %s', (_case, line) => {
  expect(findShellSyntax(line)).toBeNull();
});
