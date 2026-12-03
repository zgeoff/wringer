import { expect, test } from 'bun:test';
import { isNoDriveCall } from './is-no-drive-call.ts';

test.each([
  [
    'a call marked with its own journey ID',
    { WRINGER_JOURNEY: 'journey-7c1e-final', WRINGER_JOURNEY_NO_DRIVE: 'journey-7c1e-final' },
    true,
  ],
  ['a call with no mark and no journey', {}, false],
  ['a call with a journey and no mark', { WRINGER_JOURNEY: 'journey-7c1e' }, false],
  ['a call with a mark and no journey', { WRINGER_JOURNEY_NO_DRIVE: '1' }, false],
  [
    'a call marked with another journey ID',
    { WRINGER_JOURNEY: 'journey-7c1e', WRINGER_JOURNEY_NO_DRIVE: 'journey-7c1e-final' },
    false,
  ],
])('it answers %s with %p', (_case, env, isNoDrive) => {
  expect(isNoDriveCall(env)).toBe(isNoDrive);
});
