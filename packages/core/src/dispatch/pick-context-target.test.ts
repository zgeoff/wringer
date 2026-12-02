import { expect, test } from 'bun:test';
import { pickContextTarget } from './pick-context-target.ts';

test.each([
  {
    name: 'the session target first',
    session: 'prod',
    journey: undefined,
    saved: 'local',
    key: 'status',
    picked: 'prod',
  },
  {
    name: "the journey's target over the saved one",
    session: undefined,
    journey: 'local',
    saved: 'prod',
    key: 'status',
    picked: 'local',
  },
  {
    name: 'the saved target with no session target',
    session: undefined,
    journey: undefined,
    saved: 'prod',
    key: 'status',
    picked: 'prod',
  },
  {
    name: 'the first target with neither',
    session: undefined,
    journey: undefined,
    saved: undefined,
    key: 'status',
    picked: 'local',
  },
  {
    name: 'a saved target the registry dropped, for most commands',
    session: undefined,
    journey: undefined,
    saved: 'gone',
    key: 'status',
    picked: 'gone',
  },
  {
    name: 'the first target for `use` when the registry dropped the saved one',
    session: undefined,
    journey: undefined,
    saved: 'gone',
    key: 'use',
    picked: 'local',
  },
  {
    name: 'the saved target for `use` while the registry has it',
    session: undefined,
    journey: undefined,
    saved: 'prod',
    key: 'use',
    picked: 'prod',
  },
])('it picks $name', (row) => {
  const picked = pickContextTarget({
    targetNames: ['local', 'prod'],
    sessionTarget: row.session,
    journeyTarget: row.journey,
    savedTarget: row.saved,
    commandKey: row.key,
  });

  expect(picked).toBe(row.picked);
});
