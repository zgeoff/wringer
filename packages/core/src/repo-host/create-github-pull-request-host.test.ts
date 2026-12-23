import { expect, onTestFinished, test } from 'bun:test';
import { toSettledResult } from '@zgeoff/std';
import { createStubBin } from '@zgeoff/testing/bin';
import { createTempDir } from '@zgeoff/testing/fs';
import { createFakeGitHub } from '@zgeoff/testing/github';
import { z } from 'zod';
import { runGit } from '../git/run-git.ts';
import { runProcess } from '../host/run-process.ts';
import { createTestRepo } from '../test-utils/create-test-repo.ts';
import { createGitHubPullRequestHost } from './create-github-pull-request-host.ts';

interface SetupOptions {
  readonly env?: Readonly<Record<string, string | undefined>>;
}

async function setupTest(options: SetupOptions = {}) {
  const token = 'ghp_standintoken0123456789';

  const repo = await createTestRepo();

  onTestFinished(() => {
    repo.remove();
  });

  const github = createFakeGitHub();
  const server = github.startServer();
  const redirectTarget = createFakeGitHub();
  const redirectServer = redirectTarget.startServer();

  // A stand-in command goes in this folder, which comes first on the host's PATH.
  const bin = createTempDir('bin').path;

  await repo.git('remote', 'add', 'origin', 'https://github.com/acme/shop.git');

  const host = createGitHubPullRequestHost({
    root: repo.root,
    env: {
      GITHUB_API_URL: server.url,
      GITHUB_TOKEN: token,
      PATH: `${bin}:${process.env['PATH'] ?? ''}`,
      ...options.env,
    },
    runGit,
    runProcess,
    fetch,
  });

  return {
    token,
    host,
    github,
    apiURL: server.url,
    redirectTarget,
    redirectURL: redirectServer.url,
    bin,
    git: repo.git,
  };
}

test('#findOpen finds the one open pull request of a branch', async () => {
  const ctx = await setupTest();

  ctx.github.tokens.seed({ token: ctx.token, user: 'mira' });

  ctx.github.repos.seed({
    fullName: 'acme/shop',
    private: true,
    files: { 'README.md': '# readme' },
  });

  ctx.github.collaborators.seed({ repo: 'acme/shop', login: 'mira', permission: 'read' });

  ctx.github.pulls.seed({
    repo: 'acme/shop',
    number: 7,
    head: 'feature',
    files: { 'cart.ts': '' },
    body: 'Hello',
  });

  const found = await ctx.host.findOpen({ branch: 'feature' });

  expect(found).toStrictEqual({
    kind: 'one',
    pr: {
      number: 7,
      url: 'https://github.com/acme/shop/pull/7',
      body: 'Hello',
      baseBranch: 'main',
      state: 'open',
    },
  });

  expect(ctx.github.requests.filter((sent) => sent.method !== 'GET')).toStrictEqual([]);
});

test('#findOpen finds none for a branch with no open pull request', async () => {
  const ctx = await setupTest();

  ctx.github.tokens.seed({ token: ctx.token, user: 'mira' });

  ctx.github.repos.seed({
    fullName: 'acme/shop',
    private: true,
    files: { 'README.md': '# readme' },
  });

  ctx.github.collaborators.seed({ repo: 'acme/shop', login: 'mira', permission: 'read' });

  ctx.github.pulls.seed({
    repo: 'acme/shop',
    number: 7,
    head: 'feature',
    files: { 'cart.ts': '' },
    state: 'closed',
  });

  const found = await ctx.host.findOpen({ branch: 'feature' });

  expect(found).toStrictEqual({ kind: 'none' });
});

test('#findOpen lists every number when a branch has several open pull requests', async () => {
  const ctx = await setupTest();

  ctx.github.tokens.seed({ token: ctx.token, user: 'mira' });

  ctx.github.repos.seed({
    fullName: 'acme/shop',
    private: true,
    files: { 'README.md': '# readme' },
  });

  ctx.github.collaborators.seed({ repo: 'acme/shop', login: 'mira', permission: 'read' });
  ctx.github.branches.seed({ repo: 'acme/shop', name: 'release' });

  ctx.github.pulls.seed({
    repo: 'acme/shop',
    number: 7,
    head: 'feature',
    files: { 'cart.ts': '' },
  });

  ctx.github.pulls.seed({
    repo: 'acme/shop',
    number: 9,
    head: 'feature',
    files: { 'cart.ts': '' },
    base: 'release',
  });

  const found = await ctx.host.findOpen({ branch: 'feature' });

  expect(found).toStrictEqual({ kind: 'many', numbers: [9, 7] });
});

test('#findOpen finds a pull request by number in any state, with its merged state', async () => {
  const ctx = await setupTest();

  ctx.github.tokens.seed({ token: ctx.token, user: 'mira' });

  ctx.github.repos.seed({
    fullName: 'acme/shop',
    private: true,
    files: { 'README.md': '# readme' },
  });

  ctx.github.collaborators.seed({ repo: 'acme/shop', login: 'mira', permission: 'read' });

  ctx.github.pulls.seed({
    repo: 'acme/shop',
    number: 7,
    head: 'feature',
    files: { 'cart.ts': '' },
    merged: true,
    mergedAt: '2026-01-01T00:00:00Z',
  });

  const found = await ctx.host.findOpen({ number: 7 });

  expect(found).toMatchObject({ kind: 'one', pr: { number: 7, state: 'merged' } });
  expect(ctx.github.requests.filter((sent) => sent.method !== 'GET')).toStrictEqual([]);
});

test('#findOpen gives an empty description as an empty string', async () => {
  const ctx = await setupTest();

  ctx.github.tokens.seed({ token: ctx.token, user: 'mira' });

  ctx.github.repos.seed({
    fullName: 'acme/shop',
    private: true,
    files: { 'README.md': '# readme' },
  });

  ctx.github.collaborators.seed({ repo: 'acme/shop', login: 'mira', permission: 'read' });

  ctx.github.pulls.seed({
    repo: 'acme/shop',
    number: 7,
    head: 'feature',
    files: { 'cart.ts': '' },
    body: null,
  });

  const found = await ctx.host.findOpen({ branch: 'feature' });

  expect(found).toMatchObject({ kind: 'one', pr: { body: '' } });
});

test('#findOpen looks for the head under the owner of the branch push remote', async () => {
  const ctx = await setupTest();

  ctx.github.tokens.seed({ token: ctx.token, user: 'mira' });

  ctx.github.repos.seed({
    fullName: 'acme/shop',
    private: true,
    files: { 'README.md': '# readme' },
  });

  ctx.github.collaborators.seed({ repo: 'acme/shop', login: 'mira', permission: 'read' });

  ctx.github.pulls.seed({
    repo: 'acme/shop',
    number: 7,
    head: 'feature',
    files: { 'cart.ts': '' },
    headRepo: 'someone/shop',
  });

  await ctx.git('remote', 'add', 'fork', 'git@github.com:someone/shop.git');
  await ctx.git('config', 'branch.feature.pushRemote', 'fork');

  const found = await ctx.host.findOpen({ branch: 'feature' });

  expect(found).toMatchObject({ kind: 'one', pr: { number: 7 } });

  const lookups = ctx.github.requests.map((sent) => {
    const url = new URL(sent.path, ctx.apiURL);

    return {
      method: sent.method,
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
    };
  });

  expect(lookups).toStrictEqual([
    {
      method: 'GET',
      path: '/repos/acme/shop/pulls',
      query: { state: 'open', head: 'someone:feature', per_page: '100' },
    },
  ]);
});

test('#findOpen looks under the branch remote when the branch has no push remote', async () => {
  const ctx = await setupTest();

  ctx.github.tokens.seed({ token: ctx.token, user: 'mira' });

  ctx.github.repos.seed({
    fullName: 'acme/shop',
    private: true,
    files: { 'README.md': '# readme' },
  });

  ctx.github.collaborators.seed({ repo: 'acme/shop', login: 'mira', permission: 'read' });

  ctx.github.pulls.seed({
    repo: 'acme/shop',
    number: 7,
    head: 'feature',
    files: { 'cart.ts': '' },
    headRepo: 'someone/shop',
  });

  await ctx.git('remote', 'add', 'fork', 'git@github.com:someone/shop.git');
  await ctx.git('config', 'branch.feature.remote', 'fork');

  const found = await ctx.host.findOpen({ branch: 'feature' });

  expect(found).toMatchObject({ kind: 'one', pr: { number: 7 } });

  const lookups = ctx.github.requests.map((sent) => {
    const url = new URL(sent.path, ctx.apiURL);

    return {
      method: sent.method,
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
    };
  });

  expect(lookups).toStrictEqual([
    {
      method: 'GET',
      path: '/repos/acme/shop/pulls',
      query: { state: 'open', head: 'someone:feature', per_page: '100' },
    },
  ]);
});

test('#findOpen looks under origin when the branch has no remote', async () => {
  const ctx = await setupTest();

  ctx.github.tokens.seed({ token: ctx.token, user: 'mira' });

  ctx.github.repos.seed({
    fullName: 'acme/shop',
    private: true,
    files: { 'README.md': '# readme' },
  });

  ctx.github.collaborators.seed({ repo: 'acme/shop', login: 'mira', permission: 'read' });

  ctx.github.pulls.seed({
    repo: 'acme/shop',
    number: 7,
    head: 'feature',
    files: { 'cart.ts': '' },
  });

  await ctx.git('remote', 'add', 'fork', 'git@github.com:someone/shop.git');

  const found = await ctx.host.findOpen({ branch: 'feature' });

  expect(found).toMatchObject({ kind: 'one', pr: { number: 7 } });

  const lookups = ctx.github.requests.map((sent) => {
    const url = new URL(sent.path, ctx.apiURL);

    return {
      method: sent.method,
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
    };
  });

  expect(lookups).toStrictEqual([
    {
      method: 'GET',
      path: '/repos/acme/shop/pulls',
      query: { state: 'open', head: 'acme:feature', per_page: '100' },
    },
  ]);
});

test('#readBody reads the description of a pull request', async () => {
  const ctx = await setupTest();

  ctx.github.tokens.seed({ token: ctx.token, user: 'mira' });

  ctx.github.repos.seed({
    fullName: 'acme/shop',
    private: true,
    files: { 'README.md': '# readme' },
  });

  ctx.github.collaborators.seed({ repo: 'acme/shop', login: 'mira', permission: 'read' });

  ctx.github.pulls.seed({
    repo: 'acme/shop',
    number: 7,
    head: 'feature',
    files: { 'cart.ts': '' },
    body: 'Hello',
  });

  const view = await ctx.host.readBody(7);

  expect(view.body).toBe('Hello');
  expect(ctx.github.requests.filter((sent) => sent.method !== 'GET')).toStrictEqual([]);
});

test('#writeBody replaces the description', async () => {
  const ctx = await setupTest();

  ctx.github.tokens.seed({ token: ctx.token, user: 'mira' });

  ctx.github.repos.seed({
    fullName: 'acme/shop',
    private: true,
    files: { 'README.md': '# readme' },
  });

  ctx.github.collaborators.seed({ repo: 'acme/shop', login: 'mira', permission: 'write' });

  ctx.github.pulls.seed({
    repo: 'acme/shop',
    number: 7,
    head: 'feature',
    files: { 'cart.ts': '' },
    body: 'Hello',
  });

  await ctx.host.writeBody(7, 'New text');

  const writes = ctx.github.requests.map((sent) => {
    const body: unknown = JSON.parse(sent.body);

    return { method: sent.method, path: sent.path, body };
  });

  expect(ctx.github.pulls.read({ repo: 'acme/shop', number: 7 })?.body).toBe('New text');

  expect(writes).toStrictEqual([
    { method: 'PATCH', path: '/repos/acme/shop/pulls/7', body: { body: 'New text' } },
  ]);
});

test('it takes the repo from GITHUB_REPOSITORY over the origin remote', async () => {
  const ctx = await setupTest({ env: { GITHUB_REPOSITORY: 'other/place' } });

  ctx.github.tokens.seed({ token: ctx.token, user: 'mira' });

  ctx.github.repos.seed({
    fullName: 'other/place',
    private: true,
    files: { 'README.md': '# readme' },
  });

  ctx.github.collaborators.seed({ repo: 'other/place', login: 'mira', permission: 'read' });

  ctx.github.pulls.seed({
    repo: 'other/place',
    number: 7,
    head: 'feature',
    files: { 'cart.ts': '' },
  });

  const found = await ctx.host.findOpen({ number: 7 });

  expect(found).toMatchObject({
    kind: 'one',
    pr: { url: 'https://github.com/other/place/pull/7' },
  });

  expect(
    ctx.github.requests.map((sent) => ({ method: sent.method, path: sent.path })),
  ).toStrictEqual([{ method: 'GET', path: '/repos/other/place/pulls/7' }]);
});

test('it fails when the origin remote is not a GitHub URL', async () => {
  const ctx = await setupTest();

  await ctx.git('remote', 'set-url', 'origin', '/srv/git/shop');

  await expect(ctx.host.readBody(7)).rejects.toMatchObject({ code: 'environment' });
});

test('it maps HTTP 401 on a read to the invalid token message', async () => {
  const ctx = await setupTest({ env: { GITHUB_TOKEN: 'ghp_wrongtoken' } });

  ctx.github.tokens.seed({ token: ctx.token, user: 'mira' });

  ctx.github.repos.seed({
    fullName: 'acme/shop',
    private: true,
    files: { 'README.md': '# readme' },
  });

  ctx.github.collaborators.seed({ repo: 'acme/shop', login: 'mira', permission: 'read' });

  ctx.github.pulls.seed({
    repo: 'acme/shop',
    number: 7,
    head: 'feature',
    files: { 'cart.ts': '' },
  });

  await expect(ctx.host.readBody(7)).rejects.toMatchObject({
    code: 'environment',
    message: 'The GitHub token is not valid.',
  });

  expect(
    ctx.github.requests.map((sent) => ({ method: sent.method, path: sent.path })),
  ).toStrictEqual([{ method: 'GET', path: '/repos/acme/shop/pulls/7' }]);
});

test('it maps HTTP 403 for a token without the pull request permission to the unreachable message', async () => {
  const ctx = await setupTest();

  const app = ctx.github.apps.seed({ slug: 'cart-bot' });

  ctx.github.repos.seed({
    fullName: 'acme/shop',
    private: true,
    files: { 'README.md': '# readme' },
  });

  const installation = ctx.github.installations.seed({
    appID: app.id,
    repos: ['acme/shop'],
    permissions: { contents: 'read' },
  });

  ctx.github.tokens.seed({ token: ctx.token, installationID: installation.id });

  ctx.github.pulls.seed({
    repo: 'acme/shop',
    number: 7,
    head: 'feature',
    files: { 'cart.ts': '' },
  });

  const accepted: number[] = [];

  ctx.github.intercept(async (_request, answer) => {
    const own = await answer();

    accepted.push(own.status);

    return own;
  });

  await expect(ctx.host.readBody(7)).rejects.toMatchObject({
    code: 'environment',
    message: 'The GitHub token cannot reach this pull request.',
  });

  expect(accepted).toStrictEqual([403]);

  expect(
    ctx.github.requests.map((sent) => ({ method: sent.method, path: sent.path })),
  ).toStrictEqual([{ method: 'GET', path: '/repos/acme/shop/pulls/7' }]);
});

test('it maps HTTP 404 for a private repo the token cannot see to the unreachable message', async () => {
  const ctx = await setupTest();

  ctx.github.tokens.seed({ token: ctx.token, user: 'mira' });

  ctx.github.repos.seed({
    fullName: 'acme/shop',
    private: true,
    files: { 'README.md': '# readme' },
  });

  ctx.github.pulls.seed({
    repo: 'acme/shop',
    number: 7,
    head: 'feature',
    files: { 'cart.ts': '' },
  });

  const accepted: number[] = [];

  ctx.github.intercept(async (_request, answer) => {
    const own = await answer();

    accepted.push(own.status);

    return own;
  });

  await expect(ctx.host.readBody(7)).rejects.toMatchObject({
    code: 'environment',
    message: 'The GitHub token cannot reach this pull request.',
  });

  expect(accepted).toStrictEqual([404]);

  expect(
    ctx.github.requests.map((sent) => ({ method: sent.method, path: sent.path })),
  ).toStrictEqual([{ method: 'GET', path: '/repos/acme/shop/pulls/7' }]);
});

test('it maps HTTP 401 on a write to the invalid token message', async () => {
  const ctx = await setupTest({ env: { GITHUB_TOKEN: 'ghp_wrongtoken' } });

  ctx.github.tokens.seed({ token: ctx.token, user: 'mira' });

  ctx.github.repos.seed({
    fullName: 'acme/shop',
    private: true,
    files: { 'README.md': '# readme' },
  });

  ctx.github.collaborators.seed({ repo: 'acme/shop', login: 'mira', permission: 'write' });

  ctx.github.pulls.seed({
    repo: 'acme/shop',
    number: 7,
    head: 'feature',
    files: { 'cart.ts': '' },
    body: 'Hello',
  });

  await expect(ctx.host.writeBody(7, 'x')).rejects.toMatchObject({
    code: 'environment',
    message: 'The GitHub token is not valid.',
  });

  expect(
    ctx.github.requests.map((sent) => ({ method: sent.method, path: sent.path })),
  ).toStrictEqual([{ method: 'PATCH', path: '/repos/acme/shop/pulls/7' }]);
});

test('it maps HTTP 404 for a missing pull request to the unreachable message', async () => {
  const ctx = await setupTest();

  ctx.github.tokens.seed({ token: ctx.token, user: 'mira' });

  ctx.github.repos.seed({
    fullName: 'acme/shop',
    private: true,
    files: { 'README.md': '# readme' },
  });

  ctx.github.collaborators.seed({ repo: 'acme/shop', login: 'mira', permission: 'read' });

  ctx.github.pulls.seed({
    repo: 'acme/shop',
    number: 7,
    head: 'feature',
    files: { 'cart.ts': '' },
  });

  await expect(ctx.host.readBody(99)).rejects.toMatchObject({
    code: 'environment',
    message: 'The GitHub token cannot reach this pull request.',
  });

  expect(
    ctx.github.requests.map((sent) => ({ method: sent.method, path: sent.path })),
  ).toStrictEqual([{ method: 'GET', path: '/repos/acme/shop/pulls/99' }]);
});

test('it maps HTTP 422 on a write to the refused description message', async () => {
  const ctx = await setupTest();

  ctx.github.tokens.seed({ token: ctx.token, user: 'mira' });

  ctx.github.repos.seed({
    fullName: 'acme/shop',
    private: true,
    files: { 'README.md': '# readme' },
  });

  ctx.github.collaborators.seed({ repo: 'acme/shop', login: 'mira', permission: 'write' });

  ctx.github.pulls.seed({
    repo: 'acme/shop',
    number: 7,
    head: 'feature',
    files: { 'cart.ts': '' },
    body: 'Hello',
  });

  const accepted: number[] = [];

  ctx.github.intercept(async (_request, answer) => {
    const own = await answer();

    accepted.push(own.status);

    return Response.json({ message: 'Validation Failed' }, { status: 422 });
  });

  await expect(ctx.host.writeBody(7, 'x'.repeat(65_537))).rejects.toMatchObject({
    code: 'environment',
    message: 'GitHub refused the description.',
  });

  const written = z.object({ body: z.string() });

  const sentLengths = ctx.github.requests.map(
    (sent) => written.parse(JSON.parse(sent.body)).body.length,
  );

  expect(accepted).toStrictEqual([200]);
  expect(sentLengths).toStrictEqual([65_537]);
});

test('it reports any other status by its number', async () => {
  const ctx = await setupTest();

  ctx.github.tokens.seed({ token: ctx.token, user: 'mira' });

  ctx.github.repos.seed({
    fullName: 'acme/shop',
    private: true,
    files: { 'README.md': '# readme' },
  });

  ctx.github.collaborators.seed({ repo: 'acme/shop', login: 'mira', permission: 'read' });

  ctx.github.pulls.seed({
    repo: 'acme/shop',
    number: 7,
    head: 'feature',
    files: { 'cart.ts': '' },
  });

  const accepted: number[] = [];

  ctx.github.intercept(async (_request, answer) => {
    const own = await answer();

    accepted.push(own.status);

    return Response.json({ message: 'forced' }, { status: 502 });
  });

  await expect(ctx.host.readBody(7)).rejects.toMatchObject({
    message: 'GitHub answered HTTP 502.',
  });

  expect(accepted).toStrictEqual([200]);
});

test('it reports an unreachable GitHub without the address', async () => {
  const ctx = await setupTest({ env: { GITHUB_API_URL: 'http://127.0.0.1:1' } });

  await expect(ctx.host.readBody(7)).rejects.toMatchObject({ message: 'Could not reach GitHub.' });
});

test('it refuses a plain-HTTP API URL that is not loopback, before it sends the token', async () => {
  const ctx = await setupTest({ env: { GITHUB_API_URL: 'http://github.example.test' } });

  await expect(ctx.host.readBody(7)).rejects.toMatchObject({
    message: 'GITHUB_API_URL must be an https URL.',
  });
});

test('it sends the GITHUB_TOKEN as a bearer token', async () => {
  const ctx = await setupTest();

  ctx.github.tokens.seed({ token: ctx.token, user: 'mira' });

  ctx.github.repos.seed({
    fullName: 'acme/shop',
    private: true,
    files: { 'README.md': '# readme' },
  });

  ctx.github.collaborators.seed({ repo: 'acme/shop', login: 'mira', permission: 'read' });

  ctx.github.pulls.seed({
    repo: 'acme/shop',
    number: 7,
    head: 'feature',
    files: { 'cart.ts': '' },
  });

  await ctx.host.readBody(7);

  expect(ctx.github.requests.map((sent) => sent.headers['authorization'])).toStrictEqual([
    `Bearer ${ctx.token}`,
  ]);
});

test('it takes the token from `gh auth token` when GITHUB_TOKEN is unset', async () => {
  const ctx = await setupTest({ env: { GITHUB_TOKEN: undefined } });

  ctx.github.tokens.seed({ token: ctx.token, user: 'mira' });

  ctx.github.repos.seed({
    fullName: 'acme/shop',
    private: true,
    files: { 'README.md': '# readme' },
  });

  ctx.github.collaborators.seed({ repo: 'acme/shop', login: 'mira', permission: 'read' });

  ctx.github.pulls.seed({
    repo: 'acme/shop',
    number: 7,
    head: 'feature',
    files: { 'cart.ts': '' },
  });

  const gh = createStubBin(ctx.bin, 'gh', {
    answers: [{ args: ['auth', 'token'], stdout: `${ctx.token}\n` }],
  });

  const view = await ctx.host.readBody(7);

  expect(view.number).toBe(7);
  expect(gh.readCalls().map((call) => call.argv)).toStrictEqual([['auth', 'token']]);
});

test('it fails without a token when gh exits non-zero, and never leaks its output', async () => {
  const ctx = await setupTest({ env: { GITHUB_TOKEN: undefined } });

  const gh = createStubBin(ctx.bin, 'gh', {
    answers: [
      {
        args: ['auth', 'token'],
        exitCode: 1,
        stdout: `${ctx.token}\n`,
        stderr: `${ctx.token}\n`,
      },
    ],
  });

  const settled = await toSettledResult(ctx.host.readBody(7));

  expect(settled).toMatchObject({
    status: 'rejected',
    reason: { code: 'environment', message: 'No GitHub token was found.' },
  });

  expect(`${Bun.inspect(settled)}${JSON.stringify(settled)}`).not.toContain(ctx.token);
  expect(gh.readCalls().map((call) => call.argv)).toStrictEqual([['auth', 'token']]);
  expect(ctx.github.requests).toStrictEqual([]);
});

test('it fails without a token when gh is not installed', async () => {
  const ctx = await setupTest({ env: { GITHUB_TOKEN: undefined, PATH: '/nonexistent' } });

  await expect(ctx.host.readBody(7)).rejects.toMatchObject({
    message: 'No GitHub token was found.',
  });

  expect(ctx.github.requests).toStrictEqual([]);
});

test.each([401, 403, 404, 422, 502])(
  'it keeps the token out of the error for HTTP %i',
  async (status) => {
    const ctx = await setupTest();

    ctx.github.tokens.seed({ token: ctx.token, user: 'mira' });

    ctx.github.repos.seed({
      fullName: 'acme/shop',
      private: true,
      files: { 'README.md': '# readme' },
    });

    ctx.github.collaborators.seed({ repo: 'acme/shop', login: 'mira', permission: 'read' });

    ctx.github.pulls.seed({
      repo: 'acme/shop',
      number: 7,
      head: 'feature',
      files: { 'cart.ts': '' },
    });

    const accepted: number[] = [];

    ctx.github.intercept(async (_request, answer) => {
      const own = await answer();

      accepted.push(own.status);

      return Response.json({ message: `forced for ${ctx.token}` }, { status });
    });

    const settled = await toSettledResult(ctx.host.readBody(7));

    expect(settled.status).toBe('rejected');
    expect(`${Bun.inspect(settled)}${JSON.stringify(settled)}`).not.toContain(ctx.token);
    expect(accepted).toStrictEqual([200]);
  },
);

test('it keeps a token that is not a header value out of the error', async () => {
  const ctx = await setupTest({ env: { GITHUB_TOKEN: 'ghp_bad\ntoken' } });
  const settled = await toSettledResult(ctx.host.readBody(7));

  expect(settled.status).toBe('rejected');
  expect(`${Bun.inspect(settled)}${JSON.stringify(settled)}`).not.toContain('ghp_bad');
});

test('it does not follow a redirect with the token', async () => {
  const ctx = await setupTest();

  ctx.github.tokens.seed({ token: ctx.token, user: 'mira' });

  ctx.github.repos.seed({
    fullName: 'acme/shop',
    private: true,
    files: { 'README.md': '# readme' },
  });

  ctx.github.collaborators.seed({ repo: 'acme/shop', login: 'mira', permission: 'read' });

  ctx.github.pulls.seed({
    repo: 'acme/shop',
    number: 7,
    head: 'feature',
    files: { 'cart.ts': '' },
    body: 'Hello',
  });

  ctx.redirectTarget.tokens.seed({ token: ctx.token, user: 'mira' });

  ctx.redirectTarget.repos.seed({
    fullName: 'acme/shop',
    private: true,
    files: { 'README.md': '# readme' },
  });

  ctx.redirectTarget.collaborators.seed({ repo: 'acme/shop', login: 'mira', permission: 'read' });

  ctx.redirectTarget.pulls.seed({
    repo: 'acme/shop',
    number: 7,
    head: 'feature',
    files: { 'cart.ts': '' },
  });

  const accepted: number[] = [];

  ctx.github.intercept(async (_request, answer) => {
    const own = await answer();

    accepted.push(own.status);

    return Response.redirect(`${ctx.redirectURL}/repos/acme/shop/pulls/7`, 302);
  });

  await expect(ctx.host.readBody(7)).rejects.toMatchObject({
    message: 'GitHub answered HTTP 302.',
  });

  expect(accepted).toStrictEqual([200]);
  expect(ctx.redirectTarget.requests).toStrictEqual([]);
});

test('it refuses an API URL whose path resolves to another plain-HTTP host', async () => {
  const ctx = await setupTest({
    env: { GITHUB_API_URL: 'http://localhost//outside.example.test' },
  });

  await expect(ctx.host.readBody(7)).rejects.toMatchObject({
    message: 'GITHUB_API_URL must be an https URL.',
  });
});
