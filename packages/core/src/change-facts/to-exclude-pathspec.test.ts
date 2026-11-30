import { expect, test } from 'bun:test';
import { toExcludePathspec } from './to-exclude-pathspec.ts';

test.each([
  ['.wringer', ':(top,exclude).wringer'],
  ['.wringer/', ':(top,exclude).wringer'],
  ['./state//', ':(top,exclude)state'],
  ['tmp//state', ':(top,exclude)tmp/state'],
])('it turns %s into %s', (path, expected) => {
  expect(toExcludePathspec(path)).toBe(expected);
});
