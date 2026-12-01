import { expect, test } from 'bun:test';
import { buildMockEnvelope } from '../test-utils/build-mock-envelope.ts';
import { collectJourneyRuns } from './collect-journey-runs.ts';

test('it collects the journey runs since the doctor last ran, in order', () => {
  const before = buildMockEnvelope({ command: 'journey.run', data: { feature: 'early' } });
  const first = buildMockEnvelope({ command: 'journey.run', data: { feature: 'checkout' } });
  const second = buildMockEnvelope({ command: 'journey.run', data: { feature: 'search' } });
  const at = '2026-11-04T10:00:00.000Z';

  const runs = collectJourneyRuns([
    { type: 'envelope', at, drive: false, envelope: before },
    { type: 'doctor-passed', at, results: [] },
    { type: 'envelope', at, drive: false, envelope: first },
    { type: 'envelope', at, drive: true, envelope: buildMockEnvelope() },
    { type: 'envelope', at, drive: false, envelope: second },
  ]);

  expect(runs).toStrictEqual([first, second]);
});

test('it collects nothing once a doctor fails after a journey run', () => {
  const at = '2026-11-04T10:00:00.000Z';

  const runs = collectJourneyRuns([
    { type: 'doctor-passed', at, results: [] },
    {
      type: 'envelope',
      at,
      drive: false,
      envelope: buildMockEnvelope({ command: 'journey.run' }),
    },
    { type: 'doctor-failed', at, results: [] },
  ]);

  expect(runs).toStrictEqual([]);
});
