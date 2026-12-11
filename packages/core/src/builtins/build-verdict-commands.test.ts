import { expect, test } from 'bun:test';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { local } from '../host/local.ts';
import { createWringer } from '../registry/create-wringer.ts';
import { createShopWringer } from '../test-utils/create-shop-wringer.ts';
import { createTestSession } from '../test-utils/create-test-session.ts';
import type { Wringer } from '../types.ts';
import { doneDataSchema } from '../verdict/read-verdicts.ts';
import { reportSchema } from '../verdict/report-schema.ts';
import { WringerError } from '../wringer-error.ts';

async function setupTest() {
  const base = createShopWringer();

  const shop = await createTestSession({ wringer: base });

  const deployment = { revision: 'unset' };
  const ledger: { failure: WringerError | null } = { failure: null };

  const checked = createWringer({ name: 'ledger' })
    .target('local', { mode: 'attach', access: 'read-only', host: local() })
    .check({
      name: 'ledger',
      timeoutMs: 1000,
      input: z.strictObject({}),
      data: z.strictObject({}),
      run: () => (ledger.failure === null ? Promise.resolve({}) : Promise.reject(ledger.failure)),
    })
    .build();

  // The shop registry with a doctor check a test can fail, an attach target, `prod`, whose
  // deployment runs the commit a test sets, and its verify skill in `.claude/skills/verify`.
  const wringer: Wringer = {
    ...base,
    skillFolder: '.claude/skills/verify',
    checks: checked.checks,
    targets: new Map(
      [...base.targets].map(([name, target]) => [
        name,
        target.mode === 'attach' && name === 'prod'
          ? { ...target, revision: () => deployment.revision }
          : target,
      ]),
    ),
  };

  const reportDataSchema = z.strictObject({ report: reportSchema, markdown: z.string() });

  const run = (path: readonly string[], args: unknown = {}, feature?: string) =>
    shop.dispatch(wringer, path, args, { ...shop.session, target: 'local', feature });

  const runOn = (target: string, path: readonly string[], args: unknown = {}) =>
    shop.dispatch(wringer, path, args, { ...shop.session, target });

  return {
    root: shop.repo.root,
    git: shop.repo.git,
    state: shop.state,
    run,
    runOn,
    readHead: async () => {
      const head = await shop.repo.git('rev-parse', 'HEAD');

      return head.trim();
    },
    commit: async (file: string, subject: string) => {
      await writeFile(join(shop.repo.root, file), `${subject}\n`);

      await shop.repo.git('add', '.');
      await shop.repo.git('commit', '--quiet', '-m', subject);

      const head = await shop.repo.git('rev-parse', 'HEAD');

      return head.trim();
    },
    deploy: (revision: string) => {
      deployment.revision = revision;
    },
    failLedger: () => {
      ledger.failure = new WringerError('check-failed', { message: 'The ledger is unbalanced.' });
    },
    readVerdict: (data: unknown) => doneDataSchema.parse(data).verdict,
    readWarningCodes: (data: unknown) =>
      doneDataSchema.parse(data).verdict.warnings.map((warning) => warning.code),
    readReport: (data: unknown) => reportDataSchema.parse(data),
  };
}

test("#done records the agent's words as the verdict of the current feature", async () => {
  const ctx = await setupTest();

  await ctx.run(['up']);
  await ctx.run(['doctor']);
  await ctx.run(['use'], { feature: 'checkout' });
  await ctx.run(['action', 'receipt']);

  const up = await ctx.state.readPointers();

  const result = await ctx.run(['done'], {
    checked: 'Paid for a cart of two items, and the receipt showed 12.',
    notReached: 'The refund page: this target takes no refunds.',
  });

  expect(result.envelope).toMatchObject({ ok: true, warnings: [] });

  expect(result.envelope.data).toStrictEqual({
    verdict: {
      feature: 'checkout',
      checked: 'Paid for a cart of two items, and the receipt showed 12.',
      notReached: 'The refund page: this target takes no refunds.',
      commit: await ctx.readHead(),
      dirty: false,
      branch: 'main',
      deployedRevision: null,
      covers: { from: 1, to: expect.toBeWithin(5, 40) },
      run: up.currentRun['local'],
      at: expect.any(String),
      target: { name: 'local', evidence: 'local' },
      evidence: [
        {
          kind: 'note',
          path: expect.stringContaining('receipt.txt'),
          sha256: expect.any(String),
          scrub: 'text',
        },
      ],
      warnings: [],
    },
  });
});

test('#done takes the feature from --feature when none is current, and takes --not-reached alone', async () => {
  const ctx = await setupTest();

  await ctx.run(['up']);
  await ctx.run(['doctor']);
  await ctx.run(['action', 'count']);

  const result = await ctx.run(['done'], {
    feature: 'search',
    notReached: 'The search box: the page never loaded.',
  });

  const verdict = ctx.readVerdict(result.envelope.data);

  expect({
    feature: verdict.feature,
    checked: verdict.checked,
    notReached: verdict.notReached,
  }).toStrictEqual({
    feature: 'search',
    checked: null,
    notReached: 'The search box: the page never loaded.',
  });
});

test.each([
  {
    name: 'a feature the registry does not list',
    args: { feature: 'returns', checked: 'Returned an order.' },
    message: '`returns` is not a feature of the registry.',
  },
  {
    name: 'no feature named and none current',
    args: { checked: 'Returned an order.' },
    message: 'No feature is set.',
  },
  {
    name: 'neither --checked nor --not-reached',
    args: { feature: 'checkout' },
    message: expect.stringContaining('Pass `--checked`, `--not-reached` or both.'),
  },
  {
    name: 'a --checked text of 1,001 characters',
    args: { feature: 'checkout', checked: 'a'.repeat(1001) },
    message: expect.stringContaining(
      'checked: Keep it to 1,000 characters or fewer, and leave the detail to the evidence.',
    ),
  },
  {
    name: 'a --not-reached text of 1,001 characters',
    args: { feature: 'checkout', notReached: 'a'.repeat(1001) },
    message: expect.stringContaining(
      'notReached: Keep it to 1,000 characters or fewer, and leave the detail to the evidence.',
    ),
  },
  {
    name: 'an empty --checked text',
    args: { feature: 'checkout', checked: '' },
    message: expect.stringContaining('checked'),
  },
])('#done refuses $name with usage', async (row) => {
  const ctx = await setupTest();

  await ctx.run(['up']);

  const result = await ctx.run(['done'], row.args);

  expect({
    code: result.envelope.error?.code,
    message: result.envelope.error?.message,
  }).toStrictEqual({ code: 'usage', message: row.message });
});

test('#done stores the line breaks and the blank lines of the claim, and report reads them back', async () => {
  const ctx = await setupTest();

  await ctx.run(['up']);

  const result = await ctx.run(['done'], {
    feature: 'checkout',
    checked:
      'Paid for a cart of two items.\nThe receipt showed 12.\n\nThe stock count fell by two.',
  });

  const report = await ctx.run(['report']);

  expect({
    stored: ctx.readVerdict(result.envelope.data).checked,
    read: ctx
      .readReport(report.envelope.data)
      .report.verdicts.map((entry) => entry.verdict.checked),
  }).toStrictEqual({
    stored: 'Paid for a cart of two items.\nThe receipt showed 12.\n\nThe stock count fell by two.',
    read: ['Paid for a cart of two items.\nThe receipt showed 12.\n\nThe stock count fell by two.'],
  });
});

test('#done accepts a text of 1,000 characters', async () => {
  const ctx = await setupTest();

  await ctx.run(['up']);

  const result = await ctx.run(['done'], { feature: 'checkout', checked: 'a'.repeat(1000) });

  expect(result.envelope.ok).toBe(true);
});

test('#done refuses with not-running on a target with no running run', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['done'], { feature: 'checkout', checked: 'Paid for the cart.' });

  expect({
    code: result.envelope.error?.code,
    hint: result.envelope.error?.hint,
  }).toStrictEqual({ code: 'not-running', hint: 'Run `up --target local` first.' });
});

test('#done fails with environment when git cannot read the worktree', async () => {
  const ctx = await setupTest();

  await ctx.run(['up']);

  await writeFile(join(ctx.root, '.git', 'index'), 'not an index');

  const result = await ctx.run(['done'], { feature: 'checkout', checked: 'Paid for the cart.' });

  expect(result.envelope.error?.code).toBe('environment');
});

test('#done warns with no-doctor, and still records the verdict, when the doctor never ran', async () => {
  const ctx = await setupTest();

  await ctx.run(['up']);
  await ctx.run(['action', 'count'], {}, 'checkout');

  const result = await ctx.run(['done'], { feature: 'checkout', checked: 'Counted the notes.' });

  expect({
    ok: result.envelope.ok,
    envelope: result.envelope.warnings,
    verdict: ctx.readVerdict(result.envelope.data).warnings,
  }).toStrictEqual({
    ok: true,
    envelope: [
      {
        code: 'no-doctor',
        message: 'The doctor has not run on this run.',
        hint: 'Run `doctor --target local`, and fix what it reports.',
      },
    ],
    verdict: [
      {
        code: 'no-doctor',
        message: 'The doctor has not run on this run.',
        hint: 'Run `doctor --target local`, and fix what it reports.',
      },
    ],
  });
});

test('#done warns with doctor-failed after a doctor whose check failed', async () => {
  const ctx = await setupTest();

  ctx.failLedger();

  await ctx.run(['up']);

  const doctor = await ctx.run(['doctor']);

  await ctx.run(['action', 'count'], {}, 'checkout');

  const result = await ctx.run(['done'], { feature: 'checkout', checked: 'Counted the notes.' });

  expect({
    doctor: doctor.envelope.error?.code,
    ok: result.envelope.ok,
    warnings: ctx.readWarningCodes(result.envelope.data),
  }).toStrictEqual({ doctor: 'check-failed', ok: true, warnings: ['doctor-failed'] });
});

test('#done warns with nothing-driven when no command drove the feature since its last verdict', async () => {
  const ctx = await setupTest();

  await ctx.run(['up']);
  await ctx.run(['doctor']);
  await ctx.run(['status']);
  await ctx.run(['action', 'count'], {}, 'search');

  const result = await ctx.run(['done'], { feature: 'checkout', notReached: 'The pay button.' });

  expect(result.envelope.warnings).toStrictEqual([
    {
      code: 'nothing-driven',
      message: 'No command drove the app for checkout before `done`.',
      hint: 'Drive the feature with `--feature checkout`, then run `done` again.',
    },
  ]);
});

test('#done counts exec as a drive, with no nothing-driven warning and its row in the report', async () => {
  const ctx = await setupTest();

  await ctx.run(['up']);
  await ctx.run(['doctor']);
  await ctx.run(['exec'], { argv: ['echo', 'paid'] }, 'checkout');

  const result = await ctx.run(['done'], { feature: 'checkout', checked: 'Printed the receipt.' });
  const report = await ctx.run(['report']);

  expect({
    warnings: result.envelope.warnings,
    table: ctx
      .readReport(report.envelope.data)
      .markdown.match(/<td><code>[^<]*<\/code><\/td><td>[^,]*/gu),
  }).toStrictEqual({
    warnings: [],
    table: ['<td><code>exec</code></td><td>ok'],
  });
});

test('#done warns with stale-app once a file changed after the app started, and the hint names up --restart', async () => {
  const ctx = await setupTest();

  await ctx.run(['up']);
  await ctx.run(['doctor']);
  await ctx.run(['action', 'count'], {}, 'checkout');

  await writeFile(join(ctx.root, 'pay.ts'), 'export const pay = 2;\n');

  const result = await ctx.run(['done'], { feature: 'checkout', checked: 'Counted the notes.' });

  const verdict = ctx.readVerdict(result.envelope.data);

  expect({ dirty: verdict.dirty, warnings: verdict.warnings }).toStrictEqual({
    dirty: true,
    warnings: [
      {
        code: 'stale-app',
        message:
          'The worktree changed since the app started, so the app runs code from before the last edit.',
        hint: 'Run `up --restart --target local`, then check again.',
      },
    ],
  });
});

test('#done gives no stale-app warning after an edit to the verify skill alone', async () => {
  const ctx = await setupTest();

  const skill = join(ctx.root, '.claude', 'skills', 'verify');

  await mkdir(skill, { recursive: true });
  await writeFile(join(skill, 'map.md'), '# map\n');

  await ctx.run(['up']);
  await ctx.run(['doctor']);
  await ctx.run(['action', 'count'], {}, 'checkout');

  await writeFile(join(skill, 'map.md'), '# map, edited\n');

  const result = await ctx.run(['done'], { feature: 'checkout', checked: 'Counted the notes.' });

  expect(ctx.readVerdict(result.envelope.data).warnings).toStrictEqual([]);
});

test('#done gives no stale-app warning for a file that was already changed when the app started', async () => {
  const ctx = await setupTest();

  await writeFile(join(ctx.root, 'pay.ts'), 'export const pay = 2;\n');

  await ctx.run(['up']);
  await ctx.run(['doctor']);
  await ctx.run(['action', 'count'], {}, 'checkout');

  const result = await ctx.run(['done'], { feature: 'checkout', checked: 'Counted the notes.' });

  const verdict = ctx.readVerdict(result.envelope.data);

  expect({ dirty: verdict.dirty, warnings: verdict.warnings }).toStrictEqual({
    dirty: true,
    warnings: [],
  });
});

test('#done gives no stale-app warning after up --restart picked the change up', async () => {
  const ctx = await setupTest();

  await ctx.run(['up']);

  await writeFile(join(ctx.root, 'pay.ts'), 'export const pay = 2;\n');

  await ctx.run(['up'], { restart: true });
  await ctx.run(['doctor']);
  await ctx.run(['action', 'count'], {}, 'checkout');

  const result = await ctx.run(['done'], { feature: 'checkout', checked: 'Counted the notes.' });

  expect(result.envelope.warnings).toStrictEqual([]);
});

test('#done records the deployed commit of an attach target, with no warning while it is the head', async () => {
  const ctx = await setupTest();
  const head = await ctx.readHead();

  ctx.deploy(head);

  await ctx.runOn('prod', ['attach']);
  await ctx.runOn('prod', ['doctor']);
  await ctx.runOn('prod', ['action', 'count']);

  const result = await ctx.runOn('prod', ['done'], {
    feature: 'checkout',
    checked: 'Counted the notes.',
  });

  const verdict = ctx.readVerdict(result.envelope.data);

  expect({
    deployedRevision: verdict.deployedRevision,
    warnings: verdict.warnings,
  }).toStrictEqual({ deployedRevision: head, warnings: [] });
});

test('#done warns with revision-differs when the deployment changed between attach and done, and the hint names detach and attach', async () => {
  const ctx = await setupTest();
  const first = await ctx.readHead();
  const second = await ctx.commit('pay.ts', 'add pay');

  ctx.deploy(first);

  await ctx.git('checkout', '--quiet', '--detach', first);
  await ctx.runOn('prod', ['attach']);
  await ctx.runOn('prod', ['doctor']);
  await ctx.runOn('prod', ['action', 'count']);
  await ctx.git('checkout', '--quiet', '--detach', second);

  ctx.deploy(second);

  const result = await ctx.runOn('prod', ['done'], {
    feature: 'checkout',
    checked: 'Counted the notes.',
  });

  const verdict = ctx.readVerdict(result.envelope.data);

  expect({ deployedRevision: verdict.deployedRevision, warnings: verdict.warnings }).toStrictEqual({
    deployedRevision: second,
    warnings: [
      {
        code: 'revision-differs',
        message: `The deployment changed during the check: it ran commit ${first.slice(0, 7)} at \`attach\`, and runs ${second.slice(0, 7)} now.`,
        hint: 'Run `detach --target prod` and `attach --target prod`, then check again.',
      },
    ],
  });
});

test("#done warns with revision-differs when the deployment runs another commit than the worktree's head", async () => {
  const ctx = await setupTest();
  const first = await ctx.readHead();
  const second = await ctx.commit('pay.ts', 'add pay');

  ctx.deploy(first);

  await ctx.runOn('prod', ['attach']);
  await ctx.runOn('prod', ['doctor']);
  await ctx.runOn('prod', ['action', 'count']);

  const result = await ctx.runOn('prod', ['done'], {
    feature: 'checkout',
    checked: 'Counted the notes.',
  });

  expect(result.envelope.warnings).toStrictEqual([
    {
      code: 'revision-differs',
      message: `The deployment runs commit ${first.slice(0, 7)}, and the worktree is at ${second.slice(0, 7)}.`,
      hint: expect.stringContaining('`detach --target prod`'),
    },
  ]);
});

test('#done warns with revision-differs, and records no deployed commit, when the revision names no commit of the clone', async () => {
  const ctx = await setupTest();
  const head = await ctx.readHead();

  ctx.deploy(head);

  await ctx.runOn('prod', ['attach']);
  await ctx.runOn('prod', ['doctor']);
  await ctx.runOn('prod', ['action', 'count']);

  ctx.deploy('0123abc');

  const result = await ctx.runOn('prod', ['done'], {
    feature: 'checkout',
    checked: 'Counted the notes.',
  });

  const verdict = ctx.readVerdict(result.envelope.data);

  expect({
    ok: result.envelope.ok,
    deployedRevision: verdict.deployedRevision,
    warnings: verdict.warnings,
  }).toStrictEqual({
    ok: true,
    deployedRevision: null,
    warnings: [
      {
        code: 'revision-differs',
        message: 'The deployed revision 0123abc is not a commit of this clone.',
        hint: 'Run `git fetch origin 0123abc`, then run the command again.',
      },
    ],
  });
});

test('#done covers the commands since the last verdict of its feature, a failed one among them, and none of another feature', async () => {
  const ctx = await setupTest();

  await ctx.run(['up']);
  await ctx.run(['doctor']);
  await ctx.run(['action', 'receipt'], {}, 'checkout');

  const first = await ctx.run(['done'], { feature: 'checkout', checked: 'Kept the receipt.' });

  await ctx.run(['action', 'photo'], {}, 'search');
  await ctx.run(['action', 'echo-fail'], { text: 'no' }, 'checkout');
  await ctx.run(['action', 'count']);

  const second = await ctx.run(['done'], { feature: 'checkout', checked: 'Counted the notes.' });
  const report = await ctx.run(['report']);

  const earlier = ctx.readVerdict(first.envelope.data);
  const later = ctx.readVerdict(second.envelope.data);

  expect({
    starts: later.covers.from === earlier.covers.to + 2,
    evidence: later.evidence,
    warnings: later.warnings,
    table: ctx
      .readReport(report.envelope.data)
      .markdown.match(/<td><code>[^<]*<\/code><\/td><td>[^,]*/gu),
  }).toStrictEqual({
    starts: true,
    evidence: [],
    warnings: [],
    table: [
      '<td><code>action echo-fail</code></td><td>failed: check-failed',
      '<td><code>action count</code></td><td>ok',
    ],
  });
});

test('#report lists the latest verdict of each feature on the current branch, in registry order', async () => {
  const ctx = await setupTest();

  await ctx.run(['up']);
  await ctx.run(['doctor']);
  await ctx.run(['action', 'count'], {}, 'search');
  await ctx.run(['done'], { feature: 'search', checked: 'Found a kettle.' });
  await ctx.run(['action', 'count'], {}, 'checkout');
  await ctx.run(['done'], { feature: 'checkout', checked: 'Paid once.' });
  await ctx.run(['action', 'count'], {}, 'checkout');
  await ctx.run(['done'], { feature: 'checkout', checked: 'Paid twice.' });

  const result = await ctx.run(['report']);

  const report = ctx.readReport(result.envelope.data).report;

  expect({
    branch: report.branch,
    head: report.head,
    verdicts: report.verdicts.map((entry) => [
      entry.verdict.feature,
      entry.verdict.checked,
      entry.behind,
      entry.rebased,
    ]),
  }).toStrictEqual({
    branch: 'main',
    head: await ctx.readHead(),
    verdicts: [
      ['checkout', 'Paid twice.', 0, false],
      ['search', 'Found a kettle.', 0, false],
    ],
  });
});

test('#report needs no run, and lists nothing for a branch with no verdict', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['report']);

  expect(ctx.readReport(result.envelope.data)).toStrictEqual({
    report: { branch: 'main', head: await ctx.readHead(), verdicts: [] },
    markdown:
      '<!-- wringer:report -->\n\n<p>No verdict is recorded on this branch.</p>\n<!-- /wringer:report -->',
  });
});

test('#report counts the commits from the verdict to the head', async () => {
  const ctx = await setupTest();

  await ctx.run(['up']);
  await ctx.run(['action', 'count'], {}, 'checkout');
  await ctx.run(['done'], { feature: 'checkout', checked: 'Paid once.' });
  await ctx.commit('pay.ts', 'add pay');
  await ctx.commit('refund.ts', 'add refund');

  const result = await ctx.run(['report']);

  const data = ctx.readReport(result.envelope.data);

  expect({
    entries: data.report.verdicts.map((entry) => [entry.behind, entry.rebased]),
    says: data.markdown.includes(', 2 commits before the head ·'),
  }).toStrictEqual({ entries: [[2, false]], says: true });
});

test('#report marks a verdict whose commit is no ancestor of the head as rebased', async () => {
  const ctx = await setupTest();

  await ctx.commit('pay.ts', 'add pay');
  await ctx.run(['up']);
  await ctx.run(['action', 'count'], {}, 'checkout');
  await ctx.run(['done'], { feature: 'checkout', checked: 'Paid once.' });
  await ctx.git('commit', '--quiet', '--amend', '-m', 'add the pay page');

  const result = await ctx.run(['report']);

  const data = ctx.readReport(result.envelope.data);

  expect({
    entries: data.report.verdicts.map((entry) => [entry.behind, entry.rebased]),
    says: data.markdown.includes(', before a rebase ·'),
  }).toStrictEqual({ entries: [[null, true]], says: true });
});

test('#report leaves out a verdict that another branch recorded', async () => {
  const ctx = await setupTest();

  await ctx.run(['up']);
  await ctx.run(['action', 'count'], {}, 'checkout');
  await ctx.run(['done'], { feature: 'checkout', checked: 'Paid once.' });
  await ctx.git('checkout', '--quiet', '-b', 'refunds');

  const result = await ctx.run(['report']);

  expect(ctx.readReport(result.envelope.data).report).toMatchObject({
    branch: 'refunds',
    verdicts: [],
  });
});

test('#report lists on a detached HEAD the verdicts recorded on a detached HEAD', async () => {
  const ctx = await setupTest();

  await ctx.run(['up']);
  await ctx.run(['action', 'count'], {}, 'search');
  await ctx.run(['done'], { feature: 'search', checked: 'Found a kettle.' });
  await ctx.git('checkout', '--quiet', '--detach');
  await ctx.run(['action', 'count'], {}, 'checkout');
  await ctx.run(['done'], { feature: 'checkout', checked: 'Paid once.' });

  const result = await ctx.run(['report']);

  const report = ctx.readReport(result.envelope.data).report;

  expect({
    branch: report.branch,
    verdicts: report.verdicts.map((entry) => [entry.verdict.feature, entry.verdict.branch]),
  }).toStrictEqual({ branch: null, verdicts: [['checkout', null]] });
});

test('#done scrubs a declared secret from the claim before it stores or prints it', async () => {
  const ctx = await setupTest();

  await ctx.run(['up']);
  await ctx.run(['action', 'learn'], { text: 'planted-session-value' }, 'checkout');

  const result = await ctx.run(['done'], {
    feature: 'checkout',
    checked: 'Signed in with planted-session-value.',
  });

  const report = await ctx.run(['report']);

  expect({
    stored: ctx.readVerdict(result.envelope.data).checked,
    leaked: JSON.stringify([result.envelope, report.envelope]).includes('planted-session-value'),
  }).toStrictEqual({ stored: expect.stringContaining('Signed in with [redacted:'), leaked: false });
});
