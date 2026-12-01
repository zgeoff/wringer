import { expect, test } from 'bun:test';
import { buildMockEnvelope } from '@wringer/core/test-utils/build-mock-envelope.ts';
import { buildJourneyStop } from './build-journey-stop.ts';

function setupTest() {
  const script = {
    lines: ['', '', '', '', 'bun verify use --feature kettle', 'bun verify kettle boil', ''],
    steps: [{ number: 1, startLine: 3, endLine: 7, prose: '1. Boil it:\nExpect: steam.' }],
    endState: '',
  };

  const failedBoil = buildMockEnvelope({
    ok: false,
    command: 'kettle.boil',
    data: { celsius: 40 },
    error: { code: 'check-failed', message: 'Too cold.', hint: null },
  });

  return { script, failedBoil };
}

test('it stops at the line the trap wrote, with the failed call of that line', () => {
  const ctx = setupTest();

  const stop = buildJourneyStop({
    script: ctx.script,
    reason: 'command',
    exitCode: 1,
    trapped: '6 1\n',
    trace: [
      { line: 5, text: 'bun verify use --feature kettle' },
      { line: 6, text: 'bun verify kettle boil' },
    ],
    calls: [
      { line: 5, envelope: buildMockEnvelope({ command: 'use' }) },
      { line: 6, envelope: ctx.failedBoil },
    ],
    output: '',
  });

  expect(stop).toStrictEqual({
    step: 1,
    line: 6,
    reason: 'command',
    shell: 'bun verify kettle boil',
    exitCode: 1,
    error: { code: 'check-failed', message: 'Too cold.', hint: null },
    data: { celsius: 40 },
    expect: '1. Boil it:\nExpect: steam.',
  });
});

test('it names the failed call, not the command after it, on a line that pipes the call', () => {
  const ctx = setupTest();

  const stop = buildJourneyStop({
    script: ctx.script,
    reason: 'command',
    exitCode: 1,
    trapped: '6 1',
    trace: [
      { line: 6, text: 'bun verify kettle boil' },
      { line: 6, text: 'grep -F steam' },
    ],
    calls: [{ line: 6, envelope: ctx.failedBoil }],
    output: '',
  });

  expect(stop.shell).toBe('bun verify kettle boil');
});

test('it gives a bash test that failed no error, even after a failed call on another line', () => {
  const ctx = setupTest();

  const stop = buildJourneyStop({
    script: ctx.script,
    reason: 'command',
    exitCode: 1,
    trapped: '7 1',
    trace: [{ line: 7, text: "'[' 40 -gt 90 ']'" }],
    calls: [{ line: 6, envelope: ctx.failedBoil }],
    output: '',
  });

  expect(stop).toMatchObject({ line: 7, shell: "'[' 40 -gt 90 ']'", error: null, data: null });
});

test('it stops a timeout at the last traced line, with the exit code of the kill', () => {
  const ctx = setupTest();

  const stop = buildJourneyStop({
    script: ctx.script,
    reason: 'timeout',
    exitCode: 137,
    trapped: null,
    trace: [
      { line: 5, text: 'bun verify use --feature kettle' },
      { line: 6, text: 'sleep 600' },
    ],
    calls: [{ line: 5, envelope: buildMockEnvelope({ command: 'use' }) }],
    output: '',
  });

  expect(stop).toMatchObject({ line: 6, reason: 'timeout', shell: 'sleep 600', exitCode: 137 });
});

test('it stops a syntax error at the line bash names, with the line of the file', () => {
  const ctx = setupTest();

  const stop = buildJourneyStop({
    script: ctx.script,
    reason: 'command',
    exitCode: 2,
    trapped: null,
    trace: [],
    calls: [],
    output: "script.sh: line 5: syntax error near unexpected token `)'\n",
  });

  expect(stop).toMatchObject({ line: 5, shell: 'bun verify use --feature kettle', exitCode: 2 });
});

test('it cuts the data of the failed call to the start of its JSON past 8 KiB', () => {
  const ctx = setupTest();

  const stop = buildJourneyStop({
    script: ctx.script,
    reason: 'command',
    exitCode: 1,
    trapped: '6 1',
    trace: [],
    calls: [{ line: 6, envelope: { ...ctx.failedBoil, data: { log: 'x'.repeat(9000) } } }],
    output: '',
  });

  expect(stop.data).toBe(`{"log":"${'x'.repeat(8192 - 8)}`);
});
