import { expect, test } from 'bun:test';
import { buildMockEnvelope } from '../test-utils/build-mock-envelope.ts';
import { buildMockRunView } from '../test-utils/build-mock-run-view.ts';
import { WringerError } from '../wringer-error.ts';
import { pickLogRefusal } from './pick-log-refusal.ts';

test.each([
  { name: 'a drive', envelope: buildMockEnvelope({ command: 'notes add' }) },
  {
    name: 'a failed done',
    envelope: buildMockEnvelope({
      command: 'done',
      ok: false,
      error: { code: 'doctor-required', message: 'Run doctor.', hint: null },
    }),
  },
])('it checks nothing under the lock for $name', (row) => {
  expect(pickLogRefusal(row.envelope, buildMockRunView({ doctor: 'passed' }), {})).toBeNull();
});

test.each([
  [
    'a failed journey run of the feature',
    { feature: 'checkout', status: 'failed', stop: { line: 4, reason: 'command', shell: 'x' } },
    'check-failed',
  ],
  [
    'a passed journey run of the feature',
    { feature: 'checkout', status: 'passed', stop: null },
    null,
  ],
  [
    "another feature's failed journey run",
    { feature: 'search', status: 'failed', stop: { line: 4, reason: 'command', shell: 'x' } },
    null,
  ],
] as const)('it answers %s logged while done judged with %s', (_case, data, code) => {
  const refuse = pickLogRefusal(
    buildMockEnvelope({ command: 'done', data: { feature: 'checkout' } }),
    buildMockRunView({ doctor: 'passed' }),
    { feature: 'checkout' },
  );

  const refusal = refuse?.(
    buildMockRunView({
      doctor: 'passed',
      journeyRunsAfterDoctor: [buildMockEnvelope({ command: 'journey.run', data })],
    }),
  );

  expect(refusal?.code ?? null).toBe(code);
});

test('it refuses the verdict of a done whose doctor failed by the time its log is written', () => {
  const refuse = pickLogRefusal(
    buildMockEnvelope({ command: 'done' }),
    buildMockRunView({ doctor: 'passed', drivesAfterDoctor: [] }),
    {},
  );

  const refusal = refuse?.(buildMockRunView({ doctor: 'failed', drivesAfterDoctor: [] }));

  expect(refusal).toBeInstanceOf(WringerError);
});

test.each([
  ['the feature the call names', { feature: 'checkout' }, 'search'],
  ['the feature of the context', {}, 'checkout'],
])(
  'it refuses a verdict over the data cap for a failed journey run of %s',
  (_case, rawArgs, contextFeature) => {
    const refuse = pickLogRefusal(
      buildMockEnvelope({
        command: 'done',
        feature: contextFeature,
        data: null,
        truncated: true,
        truncatedPath: '.wringer/payload.json',
      }),
      buildMockRunView({ doctor: 'passed' }),
      rawArgs,
    );

    const refusal = refuse?.(
      buildMockRunView({
        doctor: 'passed',
        journeyRunsAfterDoctor: [
          buildMockEnvelope({
            command: 'journey.run',
            data: {
              feature: 'checkout',
              status: 'failed',
              stop: { line: 4, reason: 'command', shell: 'x' },
            },
          }),
        ],
      }),
    );

    expect(refusal?.code).toBe('check-failed');
  },
);
