import { expect, test } from 'bun:test';
import { buildRunView } from './build-run-view.ts';
import { runIDSchema } from './run-event.ts';

test('it builds no view from a log that does not start with run-started', () => {
  const view = buildRunView({
    runID: runIDSchema.parse('mf3k2a-7q1z'),
    outdated: false,
    events: [{ type: 'run-ended', at: '2026-11-04T10:00:00.000Z' }],
  });

  expect(view).toBeUndefined();
});

test('it reads a running run with its endpoints, services and supervisor from its log', () => {
  const view = buildRunView({
    runID: runIDSchema.parse('mf3k2a-7q1z'),
    outdated: false,
    events: [
      {
        type: 'run-started',
        at: '2026-11-04T10:00:00.000Z',
        target: 'local',
        mode: 'launch',
      },
      { type: 'supervisor-ready', at: '2026-11-04T10:00:01.000Z', pid: 4242, socket: 'sock' },
      {
        type: 'launch-ready',
        at: '2026-11-04T10:00:02.000Z',
        endpoints: { web: 'http://127.0.0.1:4000' },
      },
      { type: 'service-ready', at: '2026-11-04T10:00:03.000Z', service: 'browser' },
      { type: 'run-ready', at: '2026-11-04T10:00:04.000Z' },
    ],
  });

  expect(view).toStrictEqual({
    runID: 'mf3k2a-7q1z',
    target: 'local',
    mode: 'launch',
    tree: null,
    revision: null,
    outdated: false,
    status: 'running',
    startedAt: '2026-11-04T10:00:00.000Z',
    endedAt: null,
    crashReason: null,
    crashHint: null,
    endpoints: { web: 'http://127.0.0.1:4000' },
    services: ['browser'],
    supervisor: { pid: 4242, socket: 'sock' },
    doctor: 'none',
    doctorResults: [],
  });
});

test('it ignores a launch-ready event that lands after the run ended', () => {
  const view = buildRunView({
    runID: runIDSchema.parse('mf3k2a-7q1z'),
    outdated: false,
    events: [
      {
        type: 'run-started',
        at: '2026-11-04T10:00:00.000Z',
        target: 'local',
        mode: 'launch',
      },
      { type: 'run-ended', at: '2026-11-04T10:00:01.000Z' },
      {
        type: 'launch-ready',
        at: '2026-11-04T10:00:02.000Z',
        endpoints: { web: 'http://127.0.0.1:4000' },
      },
    ],
  });

  expect({ status: view?.status, endpoints: view?.endpoints }).toStrictEqual({
    status: 'ended',
    endpoints: {},
  });
});

test('it keeps the reason and the hint of a crash', () => {
  const view = buildRunView({
    runID: runIDSchema.parse('mf3k2a-7q1z'),
    outdated: false,
    events: [
      { type: 'run-started', at: '2026-11-04T10:00:00.000Z', target: 'local', mode: 'launch' },
      {
        type: 'crashed',
        at: '2026-11-04T10:00:01.000Z',
        reason: 'The kiln is not installed.',
        hint: 'Run `kiln-install`.',
      },
    ],
  });

  expect({ crashReason: view?.crashReason, crashHint: view?.crashHint }).toStrictEqual({
    crashReason: 'The kiln is not installed.',
    crashHint: 'Run `kiln-install`.',
  });
});

test('it reads a crash with no hint, as an older version logged it', () => {
  const view = buildRunView({
    runID: runIDSchema.parse('mf3k2a-7q1z'),
    outdated: false,
    events: [
      {
        type: 'run-started',
        at: '2026-11-04T10:00:00.000Z',
        target: 'local',
        mode: 'launch',
      },
      { type: 'crashed', at: '2026-11-04T10:00:01.000Z', reason: 'the app exited with code 1' },
    ],
  });

  expect({
    status: view?.status,
    crashReason: view?.crashReason,
    crashHint: view?.crashHint,
  }).toStrictEqual({
    status: 'crashed',
    crashReason: 'the app exited with code 1',
    crashHint: null,
  });
});

test('it reads the doctor as failed once a check fails after a pass', () => {
  const view = buildRunView({
    runID: runIDSchema.parse('mf3k2a-7q1z'),
    outdated: false,
    events: [
      { type: 'run-started', at: '2026-11-04T10:00:00.000Z', target: 'local', mode: 'launch' },
      { type: 'doctor-passed', at: '2026-11-04T10:00:01.000Z', results: [] },
      {
        type: 'doctor-failed',
        at: '2026-11-04T10:00:03.000Z',
        results: [
          { name: 'health', status: 'failed', durationMs: 4, code: 'check-failed', message: '503' },
        ],
      },
    ],
  });

  expect({ doctor: view?.doctor, results: view?.doctorResults }).toStrictEqual({
    doctor: 'failed',
    results: [
      { name: 'health', status: 'failed', durationMs: 4, code: 'check-failed', message: '503' },
    ],
  });
});

test('it reads the tree a launch started from', () => {
  const view = buildRunView({
    runID: runIDSchema.parse('mf3k2a-7q1z'),
    outdated: false,
    events: [
      {
        type: 'run-started',
        at: '2026-11-04T10:00:00.000Z',
        target: 'local',
        mode: 'launch',
        tree: 'c'.repeat(40),
      },
    ],
  });

  expect(view?.tree).toBe('c'.repeat(40));
});

test('it reads the revision that attach wrote', () => {
  const view = buildRunView({
    runID: runIDSchema.parse('mf3k2a-7q1z'),
    outdated: false,
    events: [
      { type: 'run-started', at: '2026-11-04T10:00:00.000Z', target: 'prod', mode: 'attach' },
      { type: 'revision-read', at: '2026-11-04T10:00:01.000Z', revision: '5e1d0a7' },
      { type: 'doctor-passed', at: '2026-11-04T10:00:02.000Z', results: [] },
    ],
  });

  expect(view?.revision).toBe('5e1d0a7');
});

test('it marks the view of a run that an older version started', () => {
  const view = buildRunView({
    runID: runIDSchema.parse('mf3k2a-7q1z'),
    outdated: true,
    events: [
      { type: 'run-started', at: '2026-11-04T10:00:00.000Z', target: 'local', mode: 'launch' },
    ],
  });

  expect(view?.outdated).toBe(true);
});
