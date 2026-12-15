import { expect, test } from 'bun:test';
import { getValuedBuiltInFlags } from './get-valued-built-in-flags.ts';

test.each([
  [['status', '--help=false'], ['--help']],
  [['--version=1'], ['--version']],
  [['status', '-h=true'], ['-h']],
  [['-v='], ['-v']],
  [['status', '-hh=false'], ['-hh']],
  [['status', '-hv=false'], ['-hv']],
  [
    ['status', '--help=false', '--version=false'],
    ['--help', '--version'],
  ],
])('it gets the built-in flags that %p gives a value', (argv, flags) => {
  expect(getValuedBuiltInFlags(argv)).toStrictEqual(flags);
});

test.each([
  [['status', '--help']],
  [['status', '--helper=true']],
  [['status', '-n=5']],
  [['status', '-h']],
  [['status', '-hv']],
  [['tilt', '--degrees', '-15']],
  [['label', '--', '--help=false']],
  [[]],
])('it gets no valued built-in flag in %p', (argv) => {
  expect(getValuedBuiltInFlags(argv)).toStrictEqual([]);
});
