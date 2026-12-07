import { expect, test } from 'bun:test';
import { findShellPlaceholder } from './find-shell-placeholder.ts';

test.each([
  ['a placeholder value', 'bun verify use --feature <name>', '<name>'],
  ['a placeholder positional', 'bun verify guide <topic>', '<topic>'],
  [
    'the first of two placeholders',
    'bun verify http request --path <path> --method <verb>',
    '<path>',
  ],
  ['a placeholder after a quoted pipe', "bun verify greet --name 'a | b' <name>", '<name>'],
])('it returns %s', (_case, text, expected) => {
  expect(findShellPlaceholder(text)).toBe(expected);
});

test.each([
  ['a line with no placeholder', 'bun verify action greet --name Wren'],
  ['a placeholder in single quotes', "bun verify action greet --name '<name>'"],
  ['a placeholder in double quotes', 'bun verify action greet --name "<name>"'],
  ['a file redirect', 'bun verify report --human > body.md'],
  ['a placeholder after a pipe', 'bun verify status | echo <file>'],
  ['a placeholder after a second command', 'bun verify up && echo <file>'],
  [
    'a placeholder after a pipe in quotes and a real pipe',
    `bun verify greet --name 'a|b' | echo <file>`,
  ],
  ['an input redirect from a file', 'bun verify publish --pr 7 <body.md'],
])('it returns null for %s', (_case, text) => {
  expect(findShellPlaceholder(text)).toBeNull();
});
