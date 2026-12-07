import { expect, test } from 'bun:test';
import { renderHumanEnvelope } from './render-human-envelope.ts';

test('it prints a failure with its code, message and hint', () => {
  const text = renderHumanEnvelope({
    wringer: 2,
    ok: false,
    command: 'action.refund',
    target: 'prod',
    instance: 'mf3k2a-7q1z',
    feature: null,
    sha: null,
    durationMs: 3,
    data: null,
    evidence: [],
    cursors: {},
    error: { code: 'read-only', message: 'The refund is a write.', hint: 'Refund on staging.' },
    warnings: [],
  });

  expect(text).toBe(
    'action.refund failed (read-only): The refund is a write.\nhint: Refund on staging.\n',
  );
});

test('it prints only the Markdown of data that carries it', () => {
  const text = renderHumanEnvelope({
    wringer: 2,
    ok: true,
    command: 'report',
    target: 'local',
    instance: null,
    feature: null,
    sha: null,
    durationMs: 9,
    data: { report: {}, markdown: '## Verification\n\n- checkout: verified' },
    evidence: [],
    cursors: {},
    error: null,
    warnings: [],
  });

  expect(text).toBe('## Verification\n\n- checkout: verified\n');
});

test('it prints the Markdown whole when the cap moved the data to a file', () => {
  const text = renderHumanEnvelope(
    {
      wringer: 2,
      ok: true,
      command: 'report',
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
    { report: {}, markdown: '## Verification\n\n- checkout: checked' },
  );

  expect(text).toBe('## Verification\n\n- checkout: checked\n');
});

test('it prints the text of a guide topic whole when the cap moved the data to a file', () => {
  const text = renderHumanEnvelope(
    {
      wringer: 2,
      ok: true,
      command: 'guide',
      target: null,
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
    { topic: 'create', text: '# Create a verify CLI\n' },
  );

  expect(text).toBe('# Create a verify CLI\n');
});

test('it names the payload file of truncated data', () => {
  const text = renderHumanEnvelope({
    wringer: 2,
    ok: true,
    command: 'action.export',
    target: 'local',
    instance: 'mf3k2a-7q1z',
    feature: null,
    sha: null,
    durationMs: 9,
    data: null,
    evidence: [],
    cursors: {},
    truncated: true,
    truncatedPath: '.wringer/runs/mf3k2a-7q1z/payload.json',
    error: null,
    warnings: [],
  });

  expect(text).toBe(
    'action.export passed\nThe data was too large to print; it is in .wringer/runs/mf3k2a-7q1z/payload.json.\n',
  );
});

test('it prints each warning with its code and hint after the output of the command', () => {
  const text = renderHumanEnvelope({
    wringer: 2,
    ok: false,
    command: 'action.refund',
    target: 'local',
    instance: 'mf3k2a-7q1z',
    feature: null,
    sha: null,
    durationMs: 3,
    data: null,
    evidence: [],
    cursors: {},
    error: { code: 'check-failed', message: 'The refund failed.', hint: 'Read the log.' },
    warnings: [
      {
        code: 'doctor-failed',
        message: 'The last doctor of this run failed.',
        hint: 'Run `doctor --target local`.',
      },
    ],
  });

  expect(text).toBe(
    'action.refund failed (check-failed): The refund failed.\nhint: Read the log.\nwarning (doctor-failed): The last doctor of this run failed.\nhint: Run `doctor --target local`.\n',
  );
});

test('it prints each warning in the data of a failed lint after the failure', () => {
  const text = renderHumanEnvelope({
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

  expect(text).toBe(
    [
      'lint failed (check-failed): 1 lint failure(s).',
      'hint: Fix each failure.',
      `warning (script): skill/references/feature-brew.md:12: The block is long. ${'Show how to brew in fewer lines. '.repeat(8)}End of the first.`,
      `warning (script): skill/references/feature-pour.md:30: The file has a numbered list. ${'Keep it for the way in. '.repeat(10)}End of the second.`,
      '',
    ].join('\n'),
  );
});

test('it prints each warning in the data of a passed lint once, in the data', () => {
  const text = renderHumanEnvelope({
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

  expect(text.match(/End of the (?:first|second)\./gu)).toStrictEqual([
    'End of the first.',
    'End of the second.',
  ]);
});

test('it prints each warning of data that the cap moved to a file after the name of the file', () => {
  const text = renderHumanEnvelope(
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
    'lint passed\nThe data was too large to print; it is in .wringer/payloads/payload.json.\nwarning (script): skill/references/feature-brew.md:12: The file has a numbered list.\n',
  );
});
