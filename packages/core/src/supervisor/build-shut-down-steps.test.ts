import { expect, test } from 'bun:test';
import { buildShutDownSteps } from './build-shut-down-steps.ts';

test.each([
  { crashReason: null, gaveUpOnStartup: false, failures: [], event: { type: 'run-ended' } },
  {
    crashReason: 'the app exited with code 3',
    gaveUpOnStartup: false,
    failures: [],
    event: { type: 'crashed', reason: 'the app exited with code 3' },
  },
  {
    crashReason: null,
    gaveUpOnStartup: false,
    failures: ['leaky/store: locked'],
    event: { type: 'crashed', reason: 'cleanup failed for leaky/store: locked' },
  },
  {
    crashReason: 'the app exited with code 3',
    gaveUpOnStartup: false,
    failures: ['leaky/store: locked'],
    event: {
      type: 'crashed',
      reason: 'the app exited with code 3; cleanup failed for leaky/store: locked',
    },
  },
  {
    crashReason: null,
    gaveUpOnStartup: true,
    failures: [],
    event: {
      type: 'crashed',
      reason: 'the startup had not finished when the stop stopped waiting for it',
    },
  },
  {
    crashReason: 'the supervisor was signalled to stop',
    gaveUpOnStartup: true,
    failures: ['leaky/store: locked'],
    event: {
      type: 'crashed',
      reason:
        'the supervisor was signalled to stop; the startup had not finished when the stop stopped waiting for it; cleanup failed for leaky/store: locked',
    },
  },
])(
  '#buildShutDownSteps ends the run with $event.type for crash $crashReason, unfinished startup $gaveUpOnStartup and failures $failures',
  (row) => {
    const steps = buildShutDownSteps({
      crashReason: row.crashReason,
      crashHint: null,
      gaveUpOnStartup: row.gaveUpOnStartup,
      failures: row.failures,
      at: '2026-11-04T10:00:00.000Z',
    });

    expect(steps.events).toStrictEqual([{ ...row.event, at: '2026-11-04T10:00:00.000Z' }]);
  },
);

test('#buildShutDownSteps says to stop the parts still up before the hint of the crash', () => {
  const steps = buildShutDownSteps({
    crashReason: 'The kiln is not installed.',
    crashHint: 'Run `kiln-install`.',
    gaveUpOnStartup: false,
    failures: ['leaky/store: locked'],
    at: '2026-11-04T10:00:00.000Z',
  });

  expect(steps.events).toStrictEqual([
    {
      type: 'crashed',
      at: '2026-11-04T10:00:00.000Z',
      reason: 'The kiln is not installed.; cleanup failed for leaky/store: locked',
      hint: 'Stop each part the message names by hand before the next `up`. Run `kiln-install`.',
    },
  ]);
});

test('#buildShutDownSteps answers a failed cleanup with an environment error that names it', () => {
  const steps = buildShutDownSteps({
    crashReason: null,
    crashHint: null,
    gaveUpOnStartup: false,
    failures: ['leaky/store: locked'],
    at: '2026-11-04T10:00:00.000Z',
  });

  expect(steps.failure).toMatchObject({
    code: 'environment',
    message: 'The run ended, and a part may still be up: cleanup failed for leaky/store: locked.',
  });
});

test('#buildShutDownSteps answers a stop that gave up on the startup with an environment error', () => {
  const steps = buildShutDownSteps({
    crashReason: null,
    crashHint: null,
    gaveUpOnStartup: true,
    failures: [],
    at: '2026-11-04T10:00:00.000Z',
  });

  expect(steps.failure).toMatchObject({
    code: 'environment',
    message:
      'The run ended, and a part may still be up: the startup had not finished when the stop stopped waiting for it.',
  });
});

test('#buildShutDownSteps answers a clean stop with no failure', () => {
  const steps = buildShutDownSteps({
    crashReason: 'the app exited with code 3',
    crashHint: null,
    gaveUpOnStartup: false,
    failures: [],
    at: '2026-11-04T10:00:00.000Z',
  });

  expect(steps.failure).toBeNull();
});

test.each([
  { gaveUpOnStartup: false, abortCommands: true },
  { gaveUpOnStartup: true, abortCommands: false },
])(
  '#buildShutDownSteps aborts the service commands: $abortCommands, after giving up on startup: $gaveUpOnStartup',
  (row) => {
    const steps = buildShutDownSteps({
      crashReason: null,
      crashHint: null,
      gaveUpOnStartup: row.gaveUpOnStartup,
      failures: [],
      at: '2026-11-04T10:00:00.000Z',
    });

    expect(steps.abortCommands).toBe(row.abortCommands);
  },
);
