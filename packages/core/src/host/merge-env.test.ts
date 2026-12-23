import { expect, test } from 'bun:test';
import { mergeEnv } from './merge-env.ts';

test('it puts the overrides on top of the base', () => {
  const env = mergeEnv({ SHELF: 'top', TILL: '1' }, { SHELF: 'low' }, 'linux');

  expect(env).toStrictEqual({ SHELF: 'low', TILL: '1' });
});

test('it keeps names that differ only in case apart on linux', () => {
  const env = mergeEnv({ Path: '/shelf' }, { PATH: '/bin' }, 'linux');

  expect(env).toStrictEqual({ Path: '/shelf', PATH: '/bin' });
});

test('it replaces a name that differs only in case on win32', () => {
  const env = mergeEnv(
    { Path: String.raw`C:\shelf`, TILL: '1' },
    { PATH: String.raw`C:\bin` },
    'win32',
  );

  expect(env).toStrictEqual({ PATH: String.raw`C:\bin`, TILL: '1' });
});
