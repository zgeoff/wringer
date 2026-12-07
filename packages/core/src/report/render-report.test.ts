import { expect, test } from 'bun:test';
import type { Warning } from '../envelope/envelope.ts';
import type {
  LocalCause,
  ReportCommand,
  ReportDocument,
  ReportFile,
} from '../report-document/report-document.ts';
import { noCuts } from '../report-plan/report-plan.ts';
import { createSecretSet } from '../secrets/create-secret-set.ts';
import type { ReportEntry, Verdict } from '../verdict/report-schema.ts';
import { renderReport } from './render-report.ts';

interface DocumentOptions {
  readonly evidence?: 'upload' | LocalCause;
  readonly verdict?: Verdict;
  readonly behind?: number | null;
  readonly rebased?: boolean;
  readonly linkHosts?: readonly string[];
}

function setupTest() {
  const digest = 'c'.repeat(64);
  const backslash = String.fromCodePoint(92);
  const secrets = createSecretSet();
  const commit = '3f2a91c'.padEnd(40, '0');
  const targetName = 'local';
  const stepName = 'browser screenshot';
  const summaryOpen = '<summary>';

  const buildVerdict = (overrides: Partial<Verdict> = {}): Verdict => ({
    feature: 'checkout',
    checked: 'Paid for a cart of two items.',
    notReached: null,
    commit,
    dirty: false,
    branch: 'pay-by-card',
    deployedRevision: null,
    covers: { from: 1, to: 6 },
    run: 'r1',
    at: '2026-11-04T10:00:00.000Z',
    target: { name: targetName, evidence: 'upload' },
    evidence: [],
    warnings: [],
    ...overrides,
  });

  const buildWarning = (overrides: Partial<Warning> = {}): Warning => ({
    code: 'no-doctor',
    message: 'The doctor has not run on this run.',
    hint: `Run \`doctor --target ${targetName}\`.`,
    ...overrides,
  });

  const buildFile = (path: string, overrides: Partial<ReportFile> = {}): ReportFile => ({
    evidence: { kind: 'screenshot', path, sha256: digest },
    bytes: 2048,
    url: null,
    refusal: null,
    ...overrides,
  });

  const buildStep = (overrides: Partial<ReportCommand> = {}): ReportCommand => ({
    name: stepName,
    ok: true,
    code: null,
    durationMs: 550,
    files: [],
    data: null,
    ...overrides,
  });

  const buildDocument = (
    commands: readonly ReportCommand[],
    options: DocumentOptions = {},
  ): ReportDocument => {
    const entry: ReportEntry = {
      verdict: options.verdict ?? buildVerdict(),
      behind: options.behind === undefined ? 0 : options.behind,
      rebased: options.rebased ?? false,
    };

    return {
      registry: 'shop',
      report: { branch: 'pay-by-card', head: 'd'.repeat(40), verdicts: [entry] },
      sections: new Map([
        [entry.verdict.feature, { entry, commands, evidence: options.evidence ?? 'upload' }],
      ]),
      linkHosts: options.linkHosts ?? [],
    };
  };

  const fence = '```json\n';

  const readDataBlock = (text: string): string => {
    const start = text.indexOf(fence) + fence.length;

    return text.slice(start, text.indexOf('\n```\n', start));
  };

  const readSummary = (text: string): string =>
    text.slice(text.indexOf(summaryOpen) + summaryOpen.length, text.indexOf('</summary>'));

  const quoteMark = '>';

  const readQuote = (text: string): string[] =>
    text.split('\n').filter((line) => line.startsWith(quoteMark));

  return {
    readQuote,
    buildVerdict,
    buildWarning,
    buildFile,
    buildStep,
    backslash,
    readDataBlock,
    readSummary,
    render: (commands: readonly ReportCommand[], options: DocumentOptions = {}) =>
      renderReport(buildDocument(commands, options), noCuts, secrets),
    renderEmpty: () =>
      renderReport(
        {
          registry: 'shop',
          report: { branch: 'pay-by-card', head: 'd'.repeat(40), verdicts: [] },
          sections: new Map(),
          linkHosts: [],
        },
        noCuts,
        secrets,
      ),
    renderWithSecret: (value: string, verdict: Verdict) => {
      secrets.add({ name: 'SHOP_API_TOKEN', value, origin: 'declared' });

      return renderReport(buildDocument([buildStep()], { verdict }), noCuts, secrets);
    },
  };
}

test('it renders one folded block for a verdict: the summary, the claim in a quote block, then the command table', () => {
  const ctx = setupTest();

  const verdict = ctx.buildVerdict({
    checked: 'Placed an order from the page.',
    notReached: 'The failure banner.',
  });

  const text = ctx.render([ctx.buildStep(), ctx.buildStep({ name: 'orders count' })], {
    verdict,
    behind: 2,
    evidence: 'upload',
  });

  expect(text).toBe(
    [
      '<!-- wringer:report -->',
      '',
      '<details>',
      '<summary>✅ <code>checkout</code> · checked at <code>3f2a91c</code>, 2 commits before the head · 2 commands · 1 s · local</summary>',
      '',
      '> **Checked.** Placed an order from the page.',
      '>',
      '> **Not reached.** The failure banner.',
      '',
      '<table>',
      '<tr><th>#</th><th>Command</th><th>Result</th><th>Evidence</th></tr>',
      '<tr><td>1</td><td><code>browser screenshot</code></td><td>ok, 550 ms</td><td></td></tr>',
      '<tr><td>2</td><td><code>orders count</code></td><td>ok, 550 ms</td><td></td></tr>',
      '</table>',
      '',
      '</details>',
      '<!-- /wringer:report -->',
    ].join('\n'),
  );
});

test('it says that the branch has no verdict when the report holds none', () => {
  const ctx = setupTest();

  expect(ctx.renderEmpty()).toBe(
    '<!-- wringer:report -->\n\n<p>No verdict is recorded on this branch.</p>\n<!-- /wringer:report -->',
  );
});

test.each([
  {
    name: 'a tick when checked is set and it has no warning',
    checked: 'Paid.',
    warned: false,
    sign: '✅',
  },
  { name: 'a warning sign when checked is not set', checked: null, warned: false, sign: '⚠️' },
  { name: 'a warning sign when it has a warning', checked: 'Paid.', warned: true, sign: '⚠️' },
])('it gives a verdict $name', (row) => {
  const ctx = setupTest();

  const verdict = ctx.buildVerdict({
    checked: row.checked,
    notReached: 'The refund page.',
    warnings: row.warned ? [ctx.buildWarning()] : [],
  });

  const summary = ctx.readSummary(ctx.render([ctx.buildStep()], { verdict }));

  expect(summary).toStartWith(`${row.sign} <code>checkout</code>`);
});

test('it keeps the tick of a verdict with uncommitted changes that is behind the head', () => {
  const ctx = setupTest();

  const text = ctx.render([ctx.buildStep()], {
    verdict: ctx.buildVerdict({ dirty: true }),
    behind: 3,
  });

  expect(ctx.readSummary(text)).toStartWith('✅ <code>checkout</code>');
});

test.each([
  {
    name: 'nothing when it is the head',
    behind: 0,
    rebased: false,
    dirty: false,
    words: 'checked at <code>3f2a91c</code> ·',
  },
  {
    name: '1 commit before the head',
    behind: 1,
    rebased: false,
    dirty: false,
    words: ', 1 commit before the head ·',
  },
  {
    name: '4 commits before the head',
    behind: 4,
    rebased: false,
    dirty: false,
    words: ', 4 commits before the head ·',
  },
  {
    name: 'before a rebase when its commit is no ancestor of the head',
    behind: null,
    rebased: true,
    dirty: false,
    words: ', before a rebase ·',
  },
  {
    name: 'with uncommitted changes when it was dirty',
    behind: 0,
    rebased: false,
    dirty: true,
    words: '</code>, with uncommitted changes ·',
  },
  {
    name: 'both the distance and the uncommitted changes',
    behind: 2,
    rebased: false,
    dirty: true,
    words: ', 2 commits before the head, with uncommitted changes ·',
  },
])('it says of the commit: $name', (row) => {
  const ctx = setupTest();

  const text = ctx.render([ctx.buildStep()], {
    verdict: ctx.buildVerdict({ dirty: row.dirty }),
    behind: row.behind,
    rebased: row.rebased,
  });

  expect(ctx.readSummary(text)).toContain(row.words);
});

test('it says nothing driven for a verdict that covers no command, and renders no table', () => {
  const ctx = setupTest();

  const verdict = ctx.buildVerdict({
    checked: null,
    notReached: 'The log line.',
    warnings: [
      ctx.buildWarning({
        code: 'nothing-driven',
        message: 'No command drove the app for checkout before `done`.',
        hint: 'Drive the feature, then run `done` again.',
      }),
    ],
  });

  const text = ctx.render([], { verdict });

  expect(text).toBe(
    [
      '<!-- wringer:report -->',
      '',
      '<details>',
      '<summary>⚠️ <code>checkout</code> · checked at <code>3f2a91c</code> · nothing driven · local</summary>',
      '',
      '> **Not reached.** The log line.',
      '',
      '**Warning:** No command drove the app for checkout before &#96;done&#96;. Drive the feature, then run &#96;done&#96; again.',
      '',
      '</details>',
      '<!-- /wringer:report -->',
    ].join('\n'),
  );
});

test('it shows a duration under a second in milliseconds', () => {
  const ctx = setupTest();
  const text = ctx.render([ctx.buildStep({ durationMs: 320 }), ctx.buildStep({ durationMs: 210 })]);

  expect(ctx.readSummary(text)).toContain('· 2 commands · 530 ms ·');
});

test('it shows the first 7 characters of a deployed revision beside the target', () => {
  const ctx = setupTest();

  const verdict = ctx.buildVerdict({
    target: { name: 'preview', evidence: 'upload' },
    deployedRevision: '5e1d0a7'.padEnd(40, '0'),
  });

  expect(ctx.render([ctx.buildStep()], { verdict })).toContain('· preview (5e1d0a7)</summary>');
});

test('it shows a claim that holds the report markers, HTML, code fences, Markdown and a mention as text, each line in the quote block', () => {
  const ctx = setupTest();

  const claim = [
    'Saw <b>bold</b> <!-- /wringer:report --> and <!-- wringer:report -->',
    '```',
    '~~~',
    '</details> **loud** _soft_ [link](https://example.test) @reviewer #12 | cell `code`',
  ].join('\n');

  const text = ctx.render([ctx.buildStep()], { verdict: ctx.buildVerdict({ checked: claim }) });

  expect({
    quoted: ctx.readQuote(text),
    openers: text.split('<!-- wringer:report -->').length - 1,
    closers: text.split('<!-- /wringer:report -->').length - 1,
    folds: text.split('</details>').length - 1,
  }).toStrictEqual({
    quoted: [
      '> **Checked.** Saw &lt;b&gt;bold&lt;/b&gt; &lt;!-- /wringer:report --&gt; and &lt;!-- wringer:report --&gt;',
      '> &#96;&#96;&#96;',
      '> &#126;&#126;&#126;',
      '> &lt;/details&gt; &#42;&#42;loud&#42;&#42; &#95;soft&#95; &#91;link&#93;(https://example.test) &#64;reviewer &#35;12 &#124; cell &#96;code&#96;',
    ],
    openers: 1,
    closers: 1,
    folds: 1,
  });
});

test('it keeps the line breaks and the blank lines of a claim, each line inside the quote block', () => {
  const ctx = setupTest();

  const verdict = ctx.buildVerdict({
    checked:
      'Paid for a cart of two items.\nThe receipt showed 12.\n\nThe stock count fell by two.',
    notReached: 'The refund page.\r\nThis target takes no refunds.',
  });

  const text = ctx.render([ctx.buildStep()], { verdict });

  expect(ctx.readQuote(text)).toStrictEqual([
    '> **Checked.** Paid for a cart of two items.',
    '> The receipt showed 12.',
    '>',
    '> The stock count fell by two.',
    '>',
    '> **Not reached.** The refund page.',
    '> This target takes no refunds.',
  ]);
});

test.each([
  { line: '- the cart page', quoted: '> &#45; the cart page' },
  { line: '+ the cart page', quoted: '> &#43; the cart page' },
  { line: '---', quoted: '> &#45;--' },
  { line: '===', quoted: '> &#61;==' },
  { line: '1. the cart page', quoted: '> 1&#46; the cart page' },
  { line: '2) the till', quoted: '> 2&#41; the till' },
  { line: '    the till drawer', quoted: '> &nbsp;&nbsp;&nbsp;&nbsp;the till drawer' },
  { line: '\tthe till drawer', quoted: '> &nbsp;&nbsp;&nbsp;&nbsp;the till drawer' },
  { line: 'the till drawer  ', quoted: '> the till drawer' },
])('it shows the claim line "$line" as text, never as a list, a heading or a code block', (row) => {
  const ctx = setupTest();
  const verdict = ctx.buildVerdict({ checked: `Looked at these.\n${row.line}\nNothing else.` });
  const text = ctx.render([ctx.buildStep()], { verdict });

  expect(ctx.readQuote(text)).toStrictEqual([
    '> **Checked.** Looked at these.',
    row.quoted,
    '> Nothing else.',
  ]);
});

test('it shows a warning whose message holds a line break on one line', () => {
  const ctx = setupTest();

  const verdict = ctx.buildVerdict({
    warnings: [
      ctx.buildWarning({
        code: 'revision-differs',
        message: 'The revision of prod could not be read:\nThe version page answered 503.',
        hint: 'Check the target.',
      }),
    ],
  });

  expect(ctx.render([ctx.buildStep()], { verdict })).toContain(
    '\n\n**Warning:** The revision of prod could not be read: The version page answered 503. Check the target.\n\n',
  );
});

test('it scrubs a secret that holds an ampersand from the claim before it escapes the claim', () => {
  const ctx = setupTest();

  const text = ctx.renderWithSecret(
    'planted&shop-token',
    ctx.buildVerdict({ checked: 'Signed in with planted&shop-token.' }),
  );

  expect(text).toContain(
    '> **Checked.** Signed in with &#91;redacted:SHOP&#95;API&#95;TOKEN&#93;.',
  );
});

test('it renders a target name holding a closing cell tag, a comment end, three backticks and the closing marker as text', () => {
  const ctx = setupTest();
  const hostile = '</td> --> ``` <!-- /wringer:report --> "x" \'y\' & z';
  const verdict = ctx.buildVerdict({ target: { name: hostile, evidence: 'upload' } });
  const command = ctx.buildStep({ name: hostile, code: hostile, ok: false });
  const text = ctx.render([command], { verdict });

  expect({
    markers: text.split('<!-- /wringer:report -->').length - 1,
    commentEnds: text.split('-->').length - 1,
    fences: text.split('```').length - 1,
    closers: text.split('</td> -->').length - 1,
  }).toStrictEqual({ markers: 1, commentEnds: 2, fences: 0, closers: 0 });
});

test('it holds no data comment', () => {
  const ctx = setupTest();

  expect(ctx.render([ctx.buildStep({ data: { count: 1 } })])).not.toContain('wringer-data');
});

test.each([
  { cause: 'target-local', note: "<code>evidence: 'upload'</code>" },
  { cause: 'recorded-local', note: 'recorded while its target kept evidence local' },
  { cause: 'target-gone', note: 'no longer in the registry' },
  { cause: 'no-upload-flag', note: '<code>--no-upload</code>' },
  { cause: 'run-log-missing', note: 'run log is gone' },
] as const)('it notes the cause $cause once in the block', (row) => {
  const ctx = setupTest();
  const text = ctx.render([], { evidence: row.cause });

  expect(text.split(row.note).length - 1).toBe(1);
});

test('it keeps only the command path in a code element, without a backtick, < or >', () => {
  const ctx = setupTest();

  expect(ctx.render([ctx.buildStep({ name: 'a`<b>' })])).toContain('<td><code>ab</code></td>');
});

test('it shows command data of an uploading section with secrets and url credentials redacted', () => {
  const ctx = setupTest();

  const data = {
    status: 200,
    apiToken: 'planted-shop-token',
    nested: {
      Authorization: 'Bearer planted-shop-token',
      url: 'https://user:planted-pass@x.test/a',
    },
  };

  const text = ctx.render([ctx.buildStep({ data })]);

  expect(ctx.readDataBlock(text)).toBe(
    [
      '{',
      '  "status": 200,',
      '  "apiToken": "[redacted]",',
      '  "nested": {',
      '    "Authorization": "[redacted]",',
      '    "url": "https://x.test/a"',
      '  }',
      '}',
    ].join('\n'),
  );

  expect(text).toContain('<th>Data</th>');
});

test('it escapes <, > and a backtick in command data as JSON escapes so a code block stays closed', () => {
  const ctx = setupTest();
  const text = ctx.render([ctx.buildStep({ data: { html: '</td>``` -->' } })]);
  const escape = (code: string) => `${ctx.backslash}u${code}`;
  const ticks = escape('0060').repeat(3);

  expect(ctx.readDataBlock(text)).toContain(
    `"html": "${escape('003c')}/td${escape('003e')}${ticks} --${escape('003e')}"`,
  );
});

test('it cuts command data longer than 2,000 code points and says so', () => {
  const ctx = setupTest();
  const text = ctx.render([ctx.buildStep({ data: { text: '😀'.repeat(3000) } })]);
  const [kept = '', note] = ctx.readDataBlock(text).split('\n… ');

  expect({ points: kept.split(/(?:)/u).length, note }).toStrictEqual({
    points: 2000,
    note: 'cut at 2,000 characters',
  });
});

test('it hides command data of a section whose evidence stays local and leaves out the Data column', () => {
  const ctx = setupTest();

  const text = ctx.render([ctx.buildStep({ data: { status: 200 } })], {
    evidence: 'recorded-local',
  });

  expect([text.includes('```json'), text.includes('<th>Data</th>')]).toStrictEqual([false, false]);
});

test.each([
  { title: 'null', data: null },
  { title: 'an empty object', data: {} },
  { title: 'an empty array', data: [] },
])('it shows no Data column for a command whose data is $title', (row) => {
  const ctx = setupTest();

  expect(ctx.render([ctx.buildStep({ data: row.data })])).not.toContain('<th>Data</th>');
});

test('it drops command data that is one evidence item of the command', () => {
  const ctx = setupTest();
  const file = ctx.buildFile('.wringer/runs/r1/features/cart.png');
  const command = ctx.buildStep({ files: [file], data: file.evidence });

  expect(ctx.render([command])).not.toContain('<th>Data</th>');
});

test('it shows an uploaded raster image as an image and another file as a link named by its kind', () => {
  const ctx = setupTest();
  const image = ctx.buildFile('a/cart.png', { url: 'https://files.example/a1/cart (1).png' });
  const trace = ctx.buildFile('a/trace.zip', { url: 'https://files.example/a1/t.zip' });
  const named = { ...trace, evidence: { ...trace.evidence, kind: 'trace' } };

  const text = ctx.render([ctx.buildStep({ files: [image, named] })], {
    linkHosts: ['files.example'],
  });

  expect(text).toContain(
    '<td><img src="https://files.example/a1/cart%20%281%29.png" width="320" /><br><a href="https://files.example/a1/t.zip">trace</a></td>',
  );
});

test('it shows a link to another host as a local file', () => {
  const ctx = setupTest();
  const other = ctx.buildFile('a/one.png', { url: 'https://evil.example/one.png' });
  const plain = ctx.buildFile('a/two.png', { url: 'http://evil.example/two.png' });

  const text = ctx.render([ctx.buildStep({ files: [other, plain] })], {
    linkHosts: ['files.example'],
  });

  expect(text).toContain('<td>one.png (2.0 KB)<br>two.png (2.0 KB)</td>');
});

test('it shows an http image as a link, never as an image', () => {
  const ctx = setupTest();
  const image = ctx.buildFile('a/cart.png', { url: 'http://files.example/a1/cart.png' });
  const text = ctx.render([ctx.buildStep({ files: [image] })], { linkHosts: ['files.example'] });

  expect(text).toContain('<td><a href="http://files.example/a1/cart.png">screenshot</a></td>');
});

test('it shows a local file by its name and size, or as missing', () => {
  const ctx = setupTest();
  const small = ctx.buildFile('a/b/cart.png', { bytes: 12 });
  const gone = ctx.buildFile('a/gone.png', { bytes: null });

  expect(ctx.render([ctx.buildStep({ files: [small, gone] })])).toContain(
    '<td>cart.png (12 B)<br>gone.png (missing)</td>',
  );
});

test('it gives the same text for the same document', () => {
  const ctx = setupTest();
  const command = ctx.buildStep({ data: { count: 1 } });

  expect(ctx.render([command])).toBe(ctx.render([command]));
});
