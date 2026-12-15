import { expect, test } from 'bun:test';
import { findValuedBuiltInFlag } from './find-valued-built-in-flag.ts';

test.each([
  [['status', '--help=false'], '--help'],
  [['--version=1'], '--version'],
  [['status', '-h=true'], '-h'],
  [['-v='], '-v'],
])('it finds the built-in flag that %p gives a value', (argv, flag) => {
  expect(findValuedBuiltInFlag(argv)).toBe(flag);
});

test.each([
  [['status', '--help']],
  [['status', '--helper=true']],
  [['label', '--', '--help=false']],
  [[]],
])('it finds no valued built-in flag in %p', (argv) => {
  expect(findValuedBuiltInFlag(argv)).toBeUndefined();
});
