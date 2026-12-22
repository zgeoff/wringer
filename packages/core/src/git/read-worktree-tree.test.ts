import { expect, onTestFinished, test } from 'bun:test';
import { mkdir, readdir, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createNodeRepoHost } from '../repo-host/create-node-repo-host.ts';
import { createTestRepo } from '../test-utils/create-test-repo.ts';
import { readWorktreeTree } from './read-worktree-tree.ts';

async function setupTest() {
  const repo = await createTestRepo();

  onTestFinished(repo.remove);

  return {
    root: repo.root,
    git: repo.git,
    readTree: (exclude: readonly string[] = []) =>
      readWorktreeTree(createNodeRepoHost(), { cwd: repo.root, exclude }),
    readHeadTree: async () => {
      const tree = await repo.git('rev-parse', 'HEAD^{tree}');

      return tree.trim();
    },
    readScratch: async () => {
      const names = await readdir(join(repo.root, '.git'));

      return names.filter((name) => name.startsWith('wringer-tree-'));
    },
  };
}

test('it reads the tree of the head commit from a worktree with no change', async () => {
  const ctx = await setupTest();
  const tree = await ctx.readTree();
  const headTree = await ctx.readHeadTree();

  expect(tree).toBe(headTree);
});

test('it reads the tree a commit of the worktree would hold, with an edit and an untracked file', async () => {
  const ctx = await setupTest();

  await writeFile(join(ctx.root, 'README.md'), '# shop, with a till\n');
  await writeFile(join(ctx.root, 'till.ts'), 'export const till = 1;\n');

  const tree = await ctx.readTree();

  await ctx.git('add', '--all');
  await ctx.git('commit', '--quiet', '-m', 'add the till');

  const committed = await ctx.readHeadTree();

  expect(tree).toBe(committed);
});

test('it reads an edit of the same length made in the same instant as the last write of the index', async () => {
  const ctx = await setupTest();

  const readme = join(ctx.root, 'README.md');

  const at = new Date('2026-11-04T10:00:00.000Z');

  // Without the change time, only the index's own time tells git to look inside the file.
  await ctx.git('config', 'core.trustctime', 'false');

  await utimes(readme, at, at);

  await ctx.git('update-index', '--refresh');

  await writeFile(readme, '# till\n');
  await utimes(readme, at, at);
  await utimes(join(ctx.root, '.git', 'index'), at, at);

  const tree = await ctx.readTree();
  const headTree = await ctx.readHeadTree();

  expect(tree).not.toBe(headTree);
});

test('it leaves out a file that git ignores', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.root, '.wringer'));
  await writeFile(join(ctx.root, '.wringer', 'log.ndjson'), '{}\n');

  const tree = await ctx.readTree([join(ctx.root, '.wringer')]);
  const headTree = await ctx.readHeadTree();

  expect(tree).toBe(headTree);
});

test('it leaves out an excluded folder that git does not ignore, tracked files and new ones', async () => {
  const ctx = await setupTest();
  const before = await ctx.readHeadTree();

  await mkdir(join(ctx.root, 'state'));
  await writeFile(join(ctx.root, 'state', 'kept.json'), '{}\n');

  await ctx.git('add', '--all');
  await ctx.git('commit', '--quiet', '-m', 'track the state folder');

  await writeFile(join(ctx.root, 'state', 'fresh.json'), '{}\n');

  const tree = await ctx.readTree([join(ctx.root, 'state')]);

  expect(tree).toBe(before);
});

test('it reads a folder name with a * as itself, so an edit to a folder it would match still counts', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.root, 'till*'));
  await mkdir(join(ctx.root, 'tills'));
  await writeFile(join(ctx.root, 'tills', 'till.ts'), 'export const till = 1;\n');

  const tree = await ctx.readTree([join(ctx.root, 'till*')]);

  await ctx.git('add', '--all');
  await ctx.git('commit', '--quiet', '-m', 'add the tills');

  const committed = await ctx.readHeadTree();

  expect(tree).toBe(committed);
});

test('it leaves out an excluded folder whose name starts with two dots', async () => {
  const ctx = await setupTest();
  const before = await ctx.readHeadTree();

  await mkdir(join(ctx.root, '..verify'));
  await writeFile(join(ctx.root, '..verify', 'map.md'), '# map\n');

  const tree = await ctx.readTree([join(ctx.root, '..verify')]);

  expect(tree).toBe(before);
});

test('it leaves the index of the repo unstaged and removes its own folder', async () => {
  const ctx = await setupTest();

  await writeFile(join(ctx.root, 'till.ts'), 'export const till = 1;\n');

  await ctx.readTree();

  const status = await ctx.git('status', '--porcelain');
  const scratch = await ctx.readScratch();

  expect({ status, scratch }).toStrictEqual({ status: '?? till.ts\n', scratch: [] });
});

test('it reads the tree of the whole repo from a folder inside it', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.root, 'app'));
  await writeFile(join(ctx.root, 'till.ts'), 'export const till = 1;\n');

  const fromRoot = await ctx.readTree();

  const fromFolder = await readWorktreeTree(createNodeRepoHost(), {
    cwd: join(ctx.root, 'app'),
    exclude: [],
  });

  expect(fromFolder).toBe(fromRoot);
});
