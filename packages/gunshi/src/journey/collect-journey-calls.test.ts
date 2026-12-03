import { expect, test } from 'bun:test';
import { buildMockEnvelope } from '@wringer/core/test-utils/build-mock-envelope.ts';
import { collectJourneyCalls } from './collect-journey-calls.ts';

test('it collects the calls tagged with the journey, in order, with their lines', () => {
  const at = '2026-11-04T10:00:00.000Z';
  const pour = buildMockEnvelope({ command: 'kettle.pour' });
  const boil = buildMockEnvelope({ command: 'kettle.boil' });

  const calls = collectJourneyCalls(
    [
      { type: 'envelope', at, drive: true, envelope: pour, journey: { id: 'brew-1', line: 9 } },
      { type: 'envelope', at, drive: true, envelope: buildMockEnvelope() },
      {
        type: 'envelope',
        at,
        drive: true,
        envelope: buildMockEnvelope(),
        journey: { id: 'brew-2', line: 4 },
      },
      { type: 'doctor-passed', at, results: [] },
      { type: 'envelope', at, drive: true, envelope: boil, journey: { id: 'brew-1', line: null } },
    ],
    'brew-1',
  );

  expect(calls).toStrictEqual([
    { line: 9, envelope: pour },
    { line: null, envelope: boil },
  ]);
});
