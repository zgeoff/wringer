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
  [
    'a ? outside quotes',
    'bun verify http request --path ./package.jso?',
    '`?` outside quotes, which the shell matches against file names',
  ],
  [
    'a * outside quotes',
    'bun verify greet --name *',
    '`*` outside quotes, which the shell matches against file names',
  ],
  [
    'a [ outside quotes',
    'bun verify greet --name [ab]c',
    '`[` outside quotes, which the shell matches against file names',
  ],
  [
    'a ~ that starts a word',
    'bun verify greet --name ~/notes',
    '`~` at the start of a word, which the shell expands to the home folder',
  ],
  [
    'an arithmetic expansion in double quotes',
    'bun verify greet --name "$[1+1]"',
    'an arithmetic expansion',
  ],
  ['an arithmetic expansion', 'bun verify greet --name $[1+1]', 'an arithmetic expansion'],
  [
    'an arithmetic expansion in parentheses',
    'bun verify greet --name "$((1+1))"',
    'an arithmetic expansion',
  ],
  [
    'a list in braces',
    'bun verify greet --name {Wren,Hale}',
    '`{` outside quotes, which the shell expands to one word for each item between the braces',
  ],
  [
    'a list in braces with a quoted item',
    'bun verify greet --name {Wren,"Ines Hale"}',
    '`{` outside quotes, which the shell expands to one word for each item between the braces',
  ],
  [
    'a range in braces',
    'bun verify greet --name tea{1..3}',
    '`{` outside quotes, which the shell expands to one word for each item between the braces',
  ],
  [
    'a ~ after the = of a word that starts with a name',
    'bun verify greet name=~',
    '`~` after `=` in a word that starts with a name, which the shell expands to the home folder',
  ],
  ['a $ before a quote', `bun verify greet --name $'Wren'`, 'a variable'],
  ['a quote left open', "bun verify greet --name O'Brien", 'an unclosed quote'],
])('it finds %s', (_case, line, expected) => {
  expect(findShellSyntax(line)).toBe(expected);
});

test.each([
  ['a plain command', 'bun verify browser goto /'],
  ['shell characters in single quotes', "bun verify db query 'select $1 | (a) > `b`; #c'"],
  ['an operator in double quotes', 'bun verify greet --name "a | b > c; (d) #e"'],
  ['an escaped dollar in double quotes', String.raw`bun verify greet --name "\$5"`],
  ['a dollar that ends double quotes', 'bun verify greet --name "5$"'],
  ['a dollar before a space in double quotes', 'bun verify greet --name "5$ each"'],
  ['a dollar before a dot', 'bun verify greet --name 5$.'],
  ['glob characters in quotes', `bun verify db query 'select * from tea' --name "[a]?"`],
  ['a list in braces in quotes', `bun verify greet --name '{Wren,Hale}'`],
  ['braces with one item', 'bun verify greet --name {Wren}'],
  ['braces with a quoted comma', 'bun verify greet --name {Wren","Hale}'],
  ['braces with an escaped comma', String.raw`bun verify greet --name {Wren\,Hale}`],
  ['braces that a space splits into words', 'bun verify greet --name { Wren, Hale }'],
  ['a ~ after the = of a flag', 'bun verify greet --name=~/notes'],
  ['a dollar before a closing bracket in double quotes', 'bun verify greet --name "5$]"'],
  ['a ~ inside a word', 'bun verify greet --name a~b'],
  ['a # inside a word', 'bun verify browser goto /#top'],
  ['an escaped space', String.raw`bun verify greet --name Wren\ Hale`],
])('it returns null for %s', (_case, line) => {
  expect(findShellSyntax(line)).toBeNull();
});
