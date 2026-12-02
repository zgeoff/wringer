import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { createTempDir } from '@zgeoff/testing/fs';
import { nodeFileSystem } from '../ci/node-file-system.ts';
import type { CommandResult, RunCommand } from '../ci/run-command.ts';
import { checkVerifyPR } from './check-verify-pr.ts';

interface Answers {
  readonly gh?: CommandResult | 'missing';
  readonly gate?: CommandResult;
  readonly baseFetched?: boolean;
}

function setupTest(answers: Answers) {
  const directory = createTempDir('check-verify-pr').path;
  const calls: string[][] = [];
  const gateBodies: string[] = [];

  const runFake: RunCommand = (argv) => {
    calls.push([...argv]);

    if (argv[0] === 'gh') {
      return answers.gh === undefined || answers.gh === 'missing'
        ? Promise.reject(new Error('spawn gh ENOENT'))
        : Promise.resolve(answers.gh);
    }

    if (argv[0] === 'git') {
      return Promise.resolve({
        exitCode: answers.baseFetched === false ? 1 : 0,
        stdout: '',
        stderr: '',
      });
    }

    const bodyFile = argv[argv.indexOf('--body-file') + 1];

    if (bodyFile !== undefined) {
      gateBodies.push(readFileSync(bodyFile, 'utf8'));
    }

    return Promise.resolve(answers.gate ?? { exitCode: 1, stdout: '', stderr: 'no gate answer' });
  };

  return {
    calls,
    gateBodies,
    runCheck: (env: Readonly<Record<string, string>> = {}) =>
      checkVerifyPR({
        cwd: directory,
        env,
        runCommand: runFake,
        fileSystem: nodeFileSystem,
        tempDirectory: directory,
        registry: 'wringer',
      }),
  };
}

test('it prints pr null and exits 2 when the branch has no PR', async () => {
  const ctx = setupTest({
    gh: { exitCode: 1, stdout: '', stderr: 'no pull requests found for branch "x"' },
  });

  const result = await ctx.runCheck();

  expect(result).toStrictEqual({
    exitCode: 2,
    error: null,
    check: {
      ok: false,
      pr: null,
      checks: [
        { name: 'pull-request', ok: false, detail: 'no pull request found for this branch' },
        { name: 'report-block', ok: false, detail: 'skipped: an earlier check failed' },
        { name: 'registry', ok: false, detail: 'skipped: an earlier check failed' },
        { name: 'gate', ok: false, detail: 'skipped: an earlier check failed' },
      ],
    },
  });
});

test('it exits 2 when gh is missing', async () => {
  const ctx = setupTest({ gh: 'missing' });

  const result = await ctx.runCheck();

  expect(result).toStrictEqual({
    exitCode: 2,
    check: null,
    error: 'gh is not installed or cannot start',
  });
});

test('it exits 2 when the base ref is not fetched', async () => {
  const ctx = setupTest({
    gh: {
      exitCode: 0,
      stdout: JSON.stringify({ number: 142, baseRefName: 'main', body: '' }),
      stderr: '',
    },
    baseFetched: false,
  });

  const result = await ctx.runCheck();

  expect(result).toStrictEqual({
    exitCode: 2,
    check: null,
    error: 'the base ref main is not fetched; fetch it, then run again',
  });
});

test('it fails report-block and shows the gate failure for a description with no report block when a feature changed', async () => {
  const ctx = setupTest({
    gh: {
      exitCode: 0,
      stdout: JSON.stringify({ number: 142, baseRefName: 'main', body: null }),
      stderr: '',
    },
    gate: {
      exitCode: 1,
      stdout: JSON.stringify({
        ok: false,
        data: { failing: [{ name: 'core', reason: 'no claim' }], unmapped: [] },
        error: { code: 'check-failed', message: 'x' },
      }),
      stderr: '',
    },
  });

  const result = await ctx.runCheck();

  expect(result).toStrictEqual({
    exitCode: 1,
    error: null,
    check: {
      ok: false,
      pr: 142,
      checks: [
        { name: 'pull-request', ok: true, detail: '#142 into main' },
        {
          name: 'report-block',
          ok: false,
          detail: 'the description holds no wringer report block',
        },
        { name: 'registry', ok: false, detail: 'skipped: an earlier check failed' },
        { name: 'gate', ok: false, detail: 'failing features: core (no claim)' },
      ],
    },
  });
});

test('it passes a description with no report block when no feature changed', async () => {
  const ctx = setupTest({
    gh: {
      exitCode: 0,
      stdout: JSON.stringify({ number: 145, baseRefName: 'main', body: 'bump a dev tool' }),
      stderr: '',
    },
    gate: {
      exitCode: 0,
      stdout: JSON.stringify({ ok: true, data: { failing: [], unmapped: [] }, error: null }),
      stderr: '',
    },
  });

  const result = await ctx.runCheck();

  expect(result).toStrictEqual({
    exitCode: 0,
    error: null,
    check: {
      ok: true,
      pr: 145,
      checks: [
        { name: 'pull-request', ok: true, detail: '#145 into main' },
        {
          name: 'report-block',
          ok: true,
          detail: 'skipped: no report block, and no feature changed',
        },
        {
          name: 'registry',
          ok: true,
          detail: 'skipped: no report block, and no feature changed',
        },
        { name: 'gate', ok: true, detail: 'skipped: no report block, and no feature changed' },
      ],
    },
  });
});

test('it gives the gate an empty description when the description holds no report block', async () => {
  const body = `<!-- wringer-data v2 {"version":2,"registry":"wringer","claims":[]} -->\n`;

  const ctx = setupTest({
    gh: {
      exitCode: 0,
      stdout: JSON.stringify({ number: 146, baseRefName: 'main', body }),
      stderr: '',
    },
    gate: {
      exitCode: 0,
      stdout: JSON.stringify({ ok: true, data: { failing: [], unmapped: [] }, error: null }),
      stderr: '',
    },
  });

  const result = await ctx.runCheck();

  expect(result.exitCode).toBe(0);
  expect(ctx.gateBodies).toStrictEqual(['']);
});

test('it fails a description with an unpaired report marker and runs no gate', async () => {
  const body = `## Verification\n\n<!-- wringer:report -->\n`;

  const ctx = setupTest({
    gh: {
      exitCode: 0,
      stdout: JSON.stringify({ number: 147, baseRefName: 'main', body }),
      stderr: '',
    },
    gate: {
      exitCode: 0,
      stdout: JSON.stringify({ ok: true, data: { failing: [], unmapped: [] }, error: null }),
      stderr: '',
    },
  });

  const result = await ctx.runCheck();

  expect(result).toStrictEqual({
    exitCode: 1,
    error: null,
    check: {
      ok: false,
      pr: 147,
      checks: [
        { name: 'pull-request', ok: true, detail: '#147 into main' },
        {
          name: 'report-block',
          ok: false,
          detail:
            'the description holds 1 opening and 0 closing report markers; it must hold one of each',
        },
        { name: 'registry', ok: false, detail: 'skipped: an earlier check failed' },
        { name: 'gate', ok: false, detail: 'skipped: an earlier check failed' },
      ],
    },
  });

  expect(ctx.gateBodies).toStrictEqual([]);
});

test('it fails registry for a report from the shop registry and skips the gate', async () => {
  const body = `## Verification\n\n<!-- wringer:report -->\nrows\n<!-- wringer-data v2 {"version":2,"registry":"shop","claims":[]} -->\n<!-- /wringer:report -->\n`;

  const ctx = setupTest({
    gh: {
      exitCode: 0,
      stdout: JSON.stringify({ number: 142, baseRefName: 'main', body }),
      stderr: '',
    },
  });

  const result = await ctx.runCheck({ PR_NUMBER: '142' });

  expect(result.check?.checks).toStrictEqual([
    { name: 'pull-request', ok: true, detail: '#142 into main' },
    { name: 'report-block', ok: true, detail: 'one report block under ## Verification' },
    { name: 'registry', ok: false, detail: 'the report is from shop; this CLI is wringer' },
    { name: 'gate', ok: false, detail: 'skipped: an earlier check failed' },
  ]);

  expect(ctx.calls[0]).toStrictEqual([
    'gh',
    'pr',
    'view',
    '142',
    '--json',
    'number,baseRefName,headRefName,body,author',
  ]);
});

test('it passes a release pull request with no report block and runs no gate', async () => {
  const ctx = setupTest({
    gh: {
      exitCode: 0,
      stdout: JSON.stringify({
        number: 140,
        baseRefName: 'main',
        headRefName: 'release-please--branches--main',
        body: 'a changelog',
      }),
      stderr: '',
    },
  });

  const result = await ctx.runCheck({ PR_NUMBER: '140' });

  expect(result).toStrictEqual({
    exitCode: 0,
    error: null,
    check: {
      ok: true,
      pr: 140,
      checks: [
        { name: 'pull-request', ok: true, detail: '#140 into main' },
        {
          name: 'report-block',
          ok: true,
          detail: 'skipped: a release pull request carries no verify report',
        },
        {
          name: 'registry',
          ok: true,
          detail: 'skipped: a release pull request carries no verify report',
        },
        {
          name: 'gate',
          ok: true,
          detail: 'skipped: a release pull request carries no verify report',
        },
      ],
    },
  });

  expect(ctx.calls.some((call) => call[0] === 'bun')).toBe(false);
});

test('it passes a renovate pull request from the renovate bot with no report block and runs no gate', async () => {
  const ctx = setupTest({
    gh: {
      exitCode: 0,
      stdout: JSON.stringify({
        number: 141,
        baseRefName: 'main',
        headRefName: 'renovate/left-pad-2.x',
        body: 'update left-pad to v2',
        author: { login: 'app/zgeoff-renovate', is_bot: true },
      }),
      stderr: '',
    },
  });

  const result = await ctx.runCheck({ PR_NUMBER: '141' });

  expect(result).toStrictEqual({
    exitCode: 0,
    error: null,
    check: {
      ok: true,
      pr: 141,
      checks: [
        { name: 'pull-request', ok: true, detail: '#141 into main' },
        {
          name: 'report-block',
          ok: true,
          detail: 'skipped: a renovate pull request carries no verify report',
        },
        {
          name: 'registry',
          ok: true,
          detail: 'skipped: a renovate pull request carries no verify report',
        },
        {
          name: 'gate',
          ok: true,
          detail: 'skipped: a renovate pull request carries no verify report',
        },
      ],
    },
  });

  expect(ctx.calls.some((call) => call[0] === 'bun')).toBe(false);
});

test('it passes a repo-sync pull request from the sync bot with no report block and runs no gate', async () => {
  const ctx = setupTest({
    gh: {
      exitCode: 0,
      stdout: JSON.stringify({
        number: 144,
        baseRefName: 'main',
        headRefName: 'repo-sync/zgeoff-tools',
        body: 'update 2 shared entries',
        author: { login: 'app/zgeoff-sync-bot', is_bot: true },
      }),
      stderr: '',
    },
  });

  const result = await ctx.runCheck({ PR_NUMBER: '144' });

  expect(result).toStrictEqual({
    exitCode: 0,
    error: null,
    check: {
      ok: true,
      pr: 144,
      checks: [
        { name: 'pull-request', ok: true, detail: '#144 into main' },
        {
          name: 'report-block',
          ok: true,
          detail: 'skipped: a repo-sync pull request carries no verify report',
        },
        {
          name: 'registry',
          ok: true,
          detail: 'skipped: a repo-sync pull request carries no verify report',
        },
        {
          name: 'gate',
          ok: true,
          detail: 'skipped: a repo-sync pull request carries no verify report',
        },
      ],
    },
  });

  expect(ctx.calls.some((call) => call[0] === 'bun')).toBe(false);
});

test.each([
  {
    who: 'a person',
    headRefName: 'repo-sync/zgeoff-tools',
    author: { login: 'some-person', is_bot: false },
  },
  {
    who: 'the renovate bot',
    headRefName: 'repo-sync/zgeoff-tools',
    author: { login: 'app/zgeoff-renovate', is_bot: true },
  },
  {
    who: 'the sync bot',
    headRefName: 'renovate/left-pad-2.x',
    author: { login: 'app/zgeoff-sync-bot', is_bot: true },
  },
  {
    who: 'a person whose login is the sync bot slug',
    headRefName: 'repo-sync/zgeoff-tools',
    author: { login: 'app/zgeoff-sync-bot', is_bot: false },
  },
  {
    who: 'a person',
    headRefName: 'renovate/left-pad-2.x',
    author: { login: 'some-person', is_bot: false },
  },
  {
    who: 'a person whose login is the bot slug',
    headRefName: 'renovate/left-pad-2.x',
    author: { login: 'app/zgeoff-renovate', is_bot: false },
  },
  {
    who: 'another bot',
    headRefName: 'renovate/left-pad-2.x',
    author: { login: 'app/other-bot', is_bot: true },
  },
  {
    who: 'the renovate bot',
    headRefName: 'update-left-pad',
    author: { login: 'app/zgeoff-renovate', is_bot: true },
  },
  { who: 'an unknown author', headRefName: 'renovate/left-pad-2.x', author: null },
])('it gates a pull request from $who on $headRefName', async (row) => {
  const ctx = setupTest({
    gh: {
      exitCode: 0,
      stdout: JSON.stringify({
        number: 143,
        baseRefName: 'main',
        headRefName: row.headRefName,
        body: '',
        author: row.author,
      }),
      stderr: '',
    },
    gate: {
      exitCode: 1,
      stdout: JSON.stringify({
        ok: false,
        data: { failing: [{ name: 'core', reason: 'no claim' }], unmapped: [] },
        error: { code: 'check-failed', message: 'x' },
      }),
      stderr: '',
    },
  });

  const result = await ctx.runCheck({ PR_NUMBER: '143' });

  expect(result.check?.checks).toStrictEqual([
    { name: 'pull-request', ok: true, detail: '#143 into main' },
    {
      name: 'report-block',
      ok: false,
      detail: 'the description holds no wringer report block',
    },
    { name: 'registry', ok: false, detail: 'skipped: an earlier check failed' },
    { name: 'gate', ok: false, detail: 'failing features: core (no claim)' },
  ]);
});

test('it prints the failing features of a gate that fails', async () => {
  const body = `## Verification\n\n<!-- wringer:report -->\n<!-- wringer-data v2 {"version":2,"registry":"wringer","claims":[]} -->\n<!-- /wringer:report -->\n`;

  const ctx = setupTest({
    gh: {
      exitCode: 0,
      stdout: JSON.stringify({ number: 142, baseRefName: 'main', body }),
      stderr: '',
    },
    gate: {
      exitCode: 1,
      stdout: JSON.stringify({
        ok: false,
        data: { failing: [{ name: 'core', reason: 'no verdict in the report' }], unmapped: [] },
        error: { message: 'x' },
      }),
      stderr: '',
    },
  });

  const result = await ctx.runCheck();

  expect(result.exitCode).toBe(1);

  expect(result.check?.checks.at(-1)).toStrictEqual({
    name: 'gate',
    ok: false,
    detail: 'failing features: core (no verdict in the report)',
  });
});

test('it exits 0 when every check passes', async () => {
  const body = `## Verification\n\n<!-- wringer:report -->\n<!-- wringer-data v2 {"version":2,"registry":"wringer","claims":[]} -->\n<!-- /wringer:report -->\n`;

  const ctx = setupTest({
    gh: {
      exitCode: 0,
      stdout: JSON.stringify({ number: 142, baseRefName: 'main', body }),
      stderr: '',
    },
    gate: {
      exitCode: 0,
      stdout: JSON.stringify({ ok: true, data: { failing: [], unmapped: [] }, error: null }),
      stderr: '',
    },
  });

  const result = await ctx.runCheck();

  expect(result.exitCode).toBe(0);
  expect(result.check?.ok).toBe(true);
});

test('it exits 2 when the gate reports an environment error', async () => {
  const body = `## Verification\n\n<!-- wringer:report -->\n<!-- wringer-data v2 {"version":2,"registry":"wringer","claims":[]} -->\n<!-- /wringer:report -->\n`;

  const ctx = setupTest({
    gh: {
      exitCode: 0,
      stdout: JSON.stringify({ number: 142, baseRefName: 'main', body }),
      stderr: '',
    },
    gate: {
      exitCode: 4,
      stdout: JSON.stringify({
        ok: false,
        data: null,
        error: { code: 'environment', message: 'git is not installed' },
      }),
      stderr: '',
    },
  });

  const result = await ctx.runCheck();

  expect(result).toStrictEqual({
    exitCode: 2,
    check: null,
    error: 'the gate could not run: git is not installed',
  });
});

test('it exits 2 when the gate prints no envelope', async () => {
  const body = `## Verification\n\n<!-- wringer:report -->\n<!-- wringer-data v2 {"version":2,"registry":"wringer","claims":[]} -->\n<!-- /wringer:report -->\n`;

  const ctx = setupTest({
    gh: {
      exitCode: 0,
      stdout: JSON.stringify({ number: 142, baseRefName: 'main', body }),
      stderr: '',
    },
    gate: { exitCode: 1, stdout: 'boom', stderr: '' },
  });

  const result = await ctx.runCheck();

  expect(result).toStrictEqual({
    exitCode: 2,
    check: null,
    error: 'the gate printed no JSON envelope',
  });
});
