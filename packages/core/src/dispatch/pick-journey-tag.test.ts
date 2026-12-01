import { expect, test } from 'bun:test';
import { pickJourneyTag } from './pick-journey-tag.ts';

test.each([
  [
    'an ID and a line',
    { WRINGER_JOURNEY: 'journey-4f2a9c', WRINGER_JOURNEY_LINE: '12' },
    { id: 'journey-4f2a9c', line: 12 },
  ],
  [
    'an ID with no line',
    { WRINGER_JOURNEY: 'journey-4f2a9c' },
    { id: 'journey-4f2a9c', line: null },
  ],
  [
    'an ID with a line that is no number',
    { WRINGER_JOURNEY: 'journey-4f2a9c', WRINGER_JOURNEY_LINE: 'twelve' },
    { id: 'journey-4f2a9c', line: null },
  ],
  [
    'an ID with line 0, which bash gives before the first command',
    { WRINGER_JOURNEY: 'journey-4f2a9c', WRINGER_JOURNEY_LINE: '0' },
    { id: 'journey-4f2a9c', line: null },
  ],
  ['no ID', { WRINGER_JOURNEY_LINE: '12' }, null],
  ['an ID that holds a slash', { WRINGER_JOURNEY: '../journey' }, null],
])('it reads %s', (_case, env, tag) => {
  expect(pickJourneyTag(env)).toStrictEqual(tag);
});
