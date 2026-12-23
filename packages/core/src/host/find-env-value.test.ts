import { expect, test } from 'bun:test';
import { findEnvValue } from './find-env-value.ts';

test('it finds the value of a name', () => {
  expect(findEnvValue({ PATH: '/bin' }, 'PATH', 'linux')).toStrictEqual('/bin');
});

test('it misses a name that differs only in case on linux', () => {
  expect(findEnvValue({ Path: '/bin' }, 'PATH', 'linux')).toBeUndefined();
});

test('it finds a name that differs only in case on win32', () => {
  expect(findEnvValue({ Path: String.raw`C:\bin` }, 'PATH', 'win32')).toStrictEqual(
    String.raw`C:\bin`,
  );
});
