import { expect, test } from 'bun:test';
import { createSecretSet } from '@wringer/core';
import { buildMockEnvelope } from '@wringer/core/test-utils/build-mock-envelope.ts';
import { buildJourneyResult } from './build-journey-result.ts';

function setupTest() {
  const shot = { kind: 'screenshot', path: '.wringer/shot.png', sha256: 'a'.repeat(64) };
  const page = { kind: 'snapshot', path: '.wringer/page.yaml', sha256: 'b'.repeat(64) };
  const later = { kind: 'snapshot', path: '.wringer/later.yaml', sha256: 'c'.repeat(64) };

  const stop = {
    step: 2,
    line: 12,
    reason: 'command' as const,
    shell: 'bun verify kettle boil',
    exitCode: 1,
    error: { code: 'check-failed' as const, message: 'Too cold.', hint: null },
    data: { log: 'steam' },
    expect: null,
  };

  return { shot, page, later, stop };
}

test('it passes a journey with no stop, with its commands, its judge items and its last snapshot', () => {
  const ctx = setupTest();

  const result = buildJourneyResult({
    feature: 'kettle',
    target: 'local',
    calls: [
      {
        line: 5,
        envelope: buildMockEnvelope({ command: 'browser.snapshot', evidence: [ctx.page] }),
      },
      {
        line: 6,
        envelope: buildMockEnvelope({
          command: 'judge',
          data: { text: 'The lid is shut.', evidence: [ctx.shot] },
        }),
      },
    ],
    stop: null,
    endState: '- The water is hot.',
    finalSnapshot: null,
    scrubValue: (value) => value,
    capBytes: 32 * 1024,
  });

  expect(result).toStrictEqual({
    feature: 'kettle',
    target: 'local',
    status: 'passed',
    commands: [
      { command: 'browser.snapshot', ok: true, durationMs: 12, error: null, evidence: [ctx.page] },
      { command: 'judge', ok: true, durationMs: 12, error: null, evidence: [] },
    ],
    judge: [{ line: 6, text: 'The lid is shut.', evidence: [ctx.shot] }],
    stop: null,
    endState: '- The water is hot.',
    final: [ctx.page],
  });
});

test.each([
  ['the snapshot after the stop when it passed', true, 'later'],
  ["the journey's last snapshot when the one after the stop failed", false, 'page'],
] as const)('it takes as final %s', (_case, ok, final) => {
  const ctx = setupTest();

  const result = buildJourneyResult({
    feature: 'kettle',
    target: 'local',
    calls: [
      {
        line: 5,
        envelope: buildMockEnvelope({ command: 'browser.snapshot', evidence: [ctx.page] }),
      },
    ],
    stop: ctx.stop,
    endState: '',
    finalSnapshot: buildMockEnvelope({
      command: 'browser.snapshot',
      ok,
      evidence: [ctx.later],
      error: ok ? null : { code: 'timeout', message: 'Slow.', hint: null },
    }),
    scrubValue: (value) => value,
    capBytes: 32 * 1024,
  });

  expect(result.final).toStrictEqual([ctx[final]]);
});

test('it cuts the stop data first, then the passed commands from the first on, and keeps the stop', () => {
  const ctx = setupTest();

  const failed = buildMockEnvelope({
    command: 'kettle.boil',
    ok: false,
    error: { code: 'check-failed', message: 'Too cold.', hint: null },
  });

  const result = buildJourneyResult({
    feature: 'kettle',
    target: 'local',
    calls: [
      { line: 5, envelope: buildMockEnvelope({ command: 'first.read' }) },
      { line: 6, envelope: buildMockEnvelope({ command: 'second.read' }) },
      { line: 7, envelope: failed },
    ],
    stop: { ...ctx.stop, data: { log: 'x'.repeat(400) } },
    endState: 'The water is hot.',
    finalSnapshot: null,
    scrubValue: (value) => value,
    capBytes: 550,
  });

  expect({
    commands: result.commands.map((command) => command.command),
    stopData: result.stop?.data,
    endState: result.endState,
  }).toStrictEqual({
    commands: ['second.read', 'kettle.boil'],
    stopData: null,
    endState: 'The water is hot.',
  });
});

test('it cuts each long text of the result with a marker, and keeps the result within the cap', () => {
  const ctx = setupTest();
  const long = 'x'.repeat(33_000);

  const result = buildJourneyResult({
    feature: 'kettle',
    target: 'local',
    calls: [
      {
        line: 6,
        envelope: buildMockEnvelope({ command: 'judge', data: { text: long, evidence: [] } }),
      },
    ],
    stop: {
      ...ctx.stop,
      shell: long,
      expect: long,
      error: { code: 'check-failed', message: long, hint: long },
    },
    endState: long,
    finalSnapshot: null,
    scrubValue: (value) => value,
    capBytes: 31 * 1024,
  });

  expect({
    fits: Buffer.byteLength(JSON.stringify(result)) <= 31 * 1024,
    step: result.stop?.step,
    shell: result.stop?.shell.endsWith('…[cut]'),
    expect: result.stop?.expect?.endsWith('…[cut]'),
    message: result.stop?.error?.message.endsWith('…[cut]'),
  }).toStrictEqual({ fits: true, step: 2, shell: true, expect: true, message: true });
});

test('it scrubs the result before it cuts it, so a second scrub keeps it within the cap', () => {
  const ctx = setupTest();
  const secrets = createSecretSet();

  secrets.add({ name: 'SAMPLE_API_TOKEN', value: 'aB93kettle', origin: 'declared' });

  const long = 'aB93kettle '.repeat(780);

  const result = buildJourneyResult({
    feature: 'kettle',
    target: 'local',
    calls: [
      {
        line: 6,
        envelope: buildMockEnvelope({ command: 'judge', data: { text: long, evidence: [] } }),
      },
    ],
    stop: {
      ...ctx.stop,
      shell: long,
      expect: long,
      error: { code: 'check-failed', message: long, hint: long },
    },
    endState: long,
    finalSnapshot: null,
    scrubValue: secrets.scrubValue,
    capBytes: 31 * 1024,
  });

  const scrubbed = JSON.stringify(secrets.scrubValue(result));

  expect({
    fits: Buffer.byteLength(scrubbed) <= 31 * 1024,
    holdsSecret: scrubbed.includes('aB93kettle'),
  }).toStrictEqual({ fits: true, holdsSecret: false });
});

test('it keeps a judge item whose text sits in a payload file, with the path of that file', () => {
  const result = buildJourneyResult({
    feature: 'kettle',
    target: 'local',
    calls: [
      {
        line: 6,
        envelope: buildMockEnvelope({
          command: 'judge',
          data: null,
          truncated: true,
          truncatedPath: '.wringer/payload.json',
        }),
      },
    ],
    stop: null,
    endState: '',
    finalSnapshot: null,
    scrubValue: (value) => value,
    capBytes: 32 * 1024,
  });

  expect(result.judge).toStrictEqual([
    { line: 6, text: null, evidence: [], truncatedPath: '.wringer/payload.json' },
  ]);
});

test('it keeps a judge item with too much evidence for the cap, with its text, its path and less evidence', () => {
  const shots = Array.from({ length: 270 }, (_, index) => ({
    kind: 'screenshot',
    path: `.wringer/shot-${index}.png`,
    sha256: 'a'.repeat(64),
  }));

  const result = buildJourneyResult({
    feature: 'kettle',
    target: 'local',
    calls: [
      {
        line: 6,
        envelope: buildMockEnvelope({
          command: 'judge',
          data: { text: 'The lid is shut.', evidence: shots },
          truncated: true,
          truncatedPath: '.wringer/payload.json',
        }),
      },
    ],
    stop: null,
    endState: 'The water is hot.',
    finalSnapshot: null,
    scrubValue: (value) => value,
    capBytes: 31 * 1024,
  });

  const [judge] = result.judge;

  expect({
    fits: Buffer.byteLength(JSON.stringify(result)) <= 31 * 1024,
    text: judge?.text,
    truncatedPath: judge?.truncatedPath,
    firstShot: judge?.evidence[0],
    cut: (judge?.evidence.length ?? 0) < shots.length,
  }).toStrictEqual({
    fits: true,
    text: 'The lid is shut.',
    truncatedPath: '.wringer/payload.json',
    firstShot: shots[0],
    cut: true,
  });
});

test('it drops the end state once no passed command is left to cut', () => {
  const ctx = setupTest();

  const result = buildJourneyResult({
    feature: 'kettle',
    target: 'local',
    calls: [{ line: 5, envelope: buildMockEnvelope({ command: 'first.read' }) }],
    stop: ctx.stop,
    endState: 'x'.repeat(2000),
    finalSnapshot: null,
    scrubValue: (value) => value,
    capBytes: 300,
  });

  expect({
    commands: result.commands,
    endState: result.endState,
    line: result.stop?.line,
  }).toStrictEqual({ commands: [], endState: '', line: 12 });
});
