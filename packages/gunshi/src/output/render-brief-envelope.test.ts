import { expect, test } from 'bun:test';
import { briefFieldLimit, renderBriefEnvelope } from './render-brief-envelope.ts';

test('it prints one line with the data and the evidence count for a success', () => {
  const text = renderBriefEnvelope({
    wringer: 2,
    ok: true,
    command: 'action.export',
    target: 'local',
    instance: 'mf3k2a-7q1z',
    feature: null,
    sha: null,
    durationMs: 9,
    data: { count: 3 },
    evidence: [{ kind: 'log', path: '.wringer/a.log', sha256: 'a'.repeat(64) }],
    cursors: {},
    error: null,
    warnings: [],
  });

  expect(text).toStrictEqual('action.export ok=true data={"count":3} evidence=1\n');
});

test('it prints the error code and message, with no data, for a failure', () => {
  const text = renderBriefEnvelope({
    wringer: 2,
    ok: false,
    command: 'action.refund',
    target: 'prod',
    instance: null,
    feature: null,
    sha: null,
    durationMs: 3,
    data: null,
    evidence: [],
    cursors: {},
    error: {
      code: 'read-only',
      message: 'The refund is a write.\nIt needs a writable target.',
      hint: 'Refund on staging.',
    },
    warnings: [],
  });

  expect(text).toStrictEqual(
    'action.refund ok=false error.code=read-only error.message=The refund is a write. It needs a writable target. evidence=0\n',
  );
});

test('it prints the message alone for a usage failure with one issue', () => {
  const text = renderBriefEnvelope({
    wringer: 2,
    ok: false,
    command: 'label',
    target: null,
    instance: null,
    feature: null,
    sha: null,
    durationMs: 0,
    data: null,
    evidence: [],
    cursors: {},
    error: {
      code: 'usage',
      message: '--shelf: Give it a value.',
      hint: null,
      issues: [{ flag: '--shelf', message: 'Give it a value.' }],
    },
    warnings: [],
  });

  expect(text).toBe(
    'label ok=false error.code=usage error.message=--shelf: Give it a value. evidence=0\n',
  );
});

test('it prints each issue after the message for a usage failure with several', () => {
  const text = renderBriefEnvelope({
    wringer: 2,
    ok: false,
    command: 'label',
    target: null,
    instance: null,
    feature: null,
    sha: null,
    durationMs: 0,
    data: null,
    evidence: [],
    cursors: {},
    error: {
      code: 'usage',
      message: 'The command line has 2 problems.',
      hint: null,
      issues: [
        { flag: '--shelf', message: 'Give it a value.' },
        { positional: 'item', message: 'Give it as a word.' },
      ],
    },
    warnings: [],
  });

  expect(text).toBe(
    'label ok=false error.code=usage error.message=The command line has 2 problems. error.issue=--shelf: Give it a value. error.issue=<item>: Give it as a word. evidence=0\n',
  );
});

test('it cuts long data at the limit and adds a marker', () => {
  const text = renderBriefEnvelope({
    wringer: 2,
    ok: true,
    command: 'action.export',
    target: 'local',
    instance: null,
    feature: null,
    sha: null,
    durationMs: 9,
    data: { rows: 'x'.repeat(500) },
    evidence: [],
    cursors: {},
    error: null,
    warnings: [],
  });

  expect(text).toStrictEqual(
    `action.export ok=true data={"rows":"${'x'.repeat(briefFieldLimit - 9)}…[truncated: run a read again without --brief, or with --get <path>] evidence=0\n`,
  );
});

test('it names the payload file of data the envelope already truncated', () => {
  const text = renderBriefEnvelope({
    wringer: 2,
    ok: true,
    command: 'action.export',
    target: 'local',
    instance: 'mf3k2a-7q1z',
    feature: null,
    sha: null,
    durationMs: 9,
    data: null,
    evidence: [
      { kind: 'payload', path: '.wringer/runs/mf3k2a-7q1z/payload.json', sha256: 'b'.repeat(64) },
    ],
    cursors: {},
    truncated: true,
    truncatedPath: '.wringer/runs/mf3k2a-7q1z/payload.json',
    error: null,
    warnings: [],
  });

  expect(text).toStrictEqual(
    'action.export ok=true data=null truncatedPath=.wringer/runs/mf3k2a-7q1z/payload.json evidence=1\n',
  );
});

test('it keeps the spacing inside data and never splits an emoji at the cut', () => {
  const text = renderBriefEnvelope({
    wringer: 2,
    ok: true,
    command: 'action.export',
    target: 'local',
    instance: null,
    feature: null,
    sha: null,
    durationMs: 9,
    data: { label: `a  b${'x'.repeat(185)}😀` },
    evidence: [],
    cursors: {},
    error: null,
    warnings: [],
  });

  expect(text).toStrictEqual(
    `action.export ok=true data={"label":"a  b${'x'.repeat(185)}😀…[truncated: run a read again without --brief, or with --get <path>] evidence=0\n`,
  );
});

test('it keeps one line and clips a long error message and a newline in a name', () => {
  const text = renderBriefEnvelope({
    wringer: 2,
    ok: false,
    command: 'first\nsecond',
    target: null,
    instance: null,
    feature: null,
    sha: null,
    durationMs: 0,
    data: null,
    evidence: [],
    cursors: {},
    error: { code: 'usage', message: `bad ${'y'.repeat(400)}`, hint: null },
    warnings: [],
  });

  expect(text).toStrictEqual(
    `first second ok=false error.code=usage error.message=bad ${'y'.repeat(196)}…[truncated: run a read again without --brief, or with --get <path>] evidence=0\n`,
  );
});

test('it keeps a joined emoji whole at the cut and escapes a line separator', () => {
  const text = renderBriefEnvelope({
    wringer: 2,
    ok: true,
    command: 'action.export',
    target: 'local',
    instance: null,
    feature: null,
    sha: null,
    durationMs: 9,
    data: { note: `x\u2028${'y'.repeat(180)}👩‍💻${'z'.repeat(20)}` },
    evidence: [],
    cursors: {},
    error: null,
    warnings: [],
  });

  expect(text).toStrictEqual(
    `action.export ok=true data={"note":"x\\u2028${'y'.repeat(180)}👩‍💻${'z'.repeat(3)}…[truncated: run a read again without --brief, or with --get <path>] evidence=0\n`,
  );
});

test('it adds each warning with its code and message after the evidence count', () => {
  const text = renderBriefEnvelope({
    wringer: 2,
    ok: true,
    command: 'orders.count',
    target: 'local',
    instance: 'mf3k2a-7q1z',
    feature: null,
    sha: null,
    durationMs: 9,
    data: { orders: 2 },
    evidence: [],
    cursors: {},
    error: null,
    warnings: [
      {
        code: 'no-doctor',
        message: 'The doctor has not passed in this run.',
        hint: 'Run `doctor --target local`.',
      },
    ],
  });

  expect(text).toStrictEqual(
    'orders.count ok=true data={"orders":2} evidence=0 warning.no-doctor=The doctor has not passed in this run.\n',
  );
});

test('it prints each warning in the data whole when lint passes', () => {
  const text = renderBriefEnvelope({
    wringer: 2,
    ok: true,
    command: 'lint',
    target: 'local',
    instance: null,
    feature: null,
    sha: null,
    durationMs: 9,
    data: {
      skill: 'skill/SKILL.md',
      failures: [],
      warnings: [
        {
          check: 'script',
          where: 'skill/references/feature-brew.md:12',
          problem: `The block is long. ${'Show how to brew in fewer lines. '.repeat(8)}End of the first.`,
        },
        {
          check: 'script',
          where: 'skill/references/feature-pour.md:30',
          problem: `The file has a numbered list. ${'Keep it for the way in. '.repeat(10)}End of the second.`,
        },
      ],
    },
    evidence: [],
    cursors: {},
    error: null,
    warnings: [],
  });

  expect({
    lines: text.split('\n').length,
    warnings: text.match(/warning\.script=\S+ .*?End of the (?:first|second)\./gu),
  }).toStrictEqual({
    lines: 2,
    warnings: [
      `warning.script=skill/references/feature-brew.md:12: The block is long. ${'Show how to brew in fewer lines. '.repeat(8)}End of the first.`,
      `warning.script=skill/references/feature-pour.md:30: The file has a numbered list. ${'Keep it for the way in. '.repeat(10)}End of the second.`,
    ],
  });
});

test('it prints each warning in the data whole when lint fails', () => {
  const text = renderBriefEnvelope({
    wringer: 2,
    ok: false,
    command: 'lint',
    target: 'local',
    instance: null,
    feature: null,
    sha: null,
    durationMs: 9,
    data: {
      skill: 'skill/SKILL.md',
      failures: [
        { check: 'command', where: 'skill/SKILL.md:9', problem: 'No command named wave.' },
      ],
      warnings: [
        {
          check: 'script',
          where: 'skill/references/feature-brew.md:12',
          problem: `The block is long. ${'Show how to brew in fewer lines. '.repeat(8)}End of the first.`,
        },
        {
          check: 'script',
          where: 'skill/references/feature-pour.md:30',
          problem: `The file has a numbered list. ${'Keep it for the way in. '.repeat(10)}End of the second.`,
        },
      ],
    },
    evidence: [],
    cursors: {},
    error: { code: 'check-failed', message: '1 lint failure(s).', hint: 'Fix each failure.' },
    warnings: [],
  });

  expect({
    lines: text.split('\n').length,
    warnings: text.match(/warning\.script=\S+ .*?End of the (?:first|second)\./gu),
  }).toStrictEqual({
    lines: 2,
    warnings: [
      `warning.script=skill/references/feature-brew.md:12: The block is long. ${'Show how to brew in fewer lines. '.repeat(8)}End of the first.`,
      `warning.script=skill/references/feature-pour.md:30: The file has a numbered list. ${'Keep it for the way in. '.repeat(10)}End of the second.`,
    ],
  });
});

test('it prints each warning of data that the cap moved to a file', () => {
  const text = renderBriefEnvelope(
    {
      wringer: 2,
      ok: true,
      command: 'lint',
      target: 'local',
      instance: null,
      feature: null,
      sha: null,
      durationMs: 9,
      data: null,
      evidence: [],
      cursors: {},
      truncated: true,
      truncatedPath: '.wringer/payloads/payload.json',
      error: null,
      warnings: [],
    },
    {
      skill: 'skill/SKILL.md',
      failures: [],
      warnings: [
        {
          check: 'script',
          where: 'skill/references/feature-brew.md:12',
          problem: 'The file has a numbered list.',
        },
      ],
    },
  );

  expect(text).toBe(
    'lint ok=true data=null truncatedPath=.wringer/payloads/payload.json evidence=0 warning.script=skill/references/feature-brew.md:12: The file has a numbered list.\n',
  );
});
