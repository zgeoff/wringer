import { expect, onTestFinished, test } from 'bun:test';
import { createTempDir } from '@zgeoff/testing/fs';
import { createTestRepo } from '../test-utils/create-test-repo.ts';
import { readHeadFacts } from './read-head-facts.ts';
import { runGit } from './run-git.ts';

async function setupTest() {
  const repo = await createTestRepo();

  onTestFinished(repo.remove);

  return { git: repo.git, readHeadFacts: () => readHeadFacts({ runGit }, repo.root) };
}

test('it reads the commit and the branch', async () => {
  const ctx = await setupTest();
  const facts = await ctx.readHeadFacts();
  const commit = await ctx.git('rev-parse', 'HEAD');

  expect(facts).toStrictEqual({ commit: commit.trim(), branch: 'main' });
});

test('it reads no branch on a detached HEAD', async () => {
  const ctx = await setupTest();

  await ctx.git('checkout', '--quiet', '--detach');

  const facts = await ctx.readHeadFacts();

  expect(facts.branch).toBeNull();
});

test('it asks for a first commit in a repo that has none', async () => {
  const ctx = await setupTest();

  await ctx.git('update-ref', '-d', 'HEAD');

  await expect(ctx.readHeadFacts()).rejects.toMatchObject({
    code: 'environment',
    message: 'HEAD names no commit, as in a repo that has none yet.',
    hint: 'Make a first commit, then run the command again.',
  });
});

test("it keeps git's own error for a folder outside a repo", async () => {
  const folder = createTempDir('read-head-facts').path;

  await expect(readHeadFacts({ runGit }, folder)).rejects.toMatchObject({
    code: 'environment',
    message: expect.stringContaining('not a git repository'),
  });
});
