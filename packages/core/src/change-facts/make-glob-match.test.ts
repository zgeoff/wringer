import { expect, test } from 'bun:test';
import { makeGlobMatch } from './make-glob-match.ts';

test.each([
  ['README.md', ['**/*.md'], true],
  ['docs/guide/start.md', ['**/*.md'], true],
  ['src/pay.ts', ['docs/**', 'src/*.ts'], true],
  ['src/pay.ts', ['docs/**', '**/*.md'], false],
  ['src/pay.ts', [], false],
  ['src/pay.ts', ['src/pay.ts'], true],
  ['src/pay.tsx', ['src/pay.ts'], false],
  ['src/[id].ts', [String.raw`src/\[id\].ts`], true],
  ['src/i.ts', [String.raw`src/\[id\].ts`], false],
  ['src/(shop)/+page.ts', [String.raw`src/\(shop\)/\+page.ts`], true],
  ['src/a.ts', [String.raw`src/\*.ts`], false],
  ['src/*.ts', [String.raw`src/\*.ts`], true],
  ['src/\t.ts', [String.raw`src/\t.ts`], true],
  ['src/t.ts', [String.raw`src/\t.ts`], false],
])('it matches %s against %j: %p', (path, globs, expected) => {
  expect(makeGlobMatch(globs)(path)).toBe(expected);
});
