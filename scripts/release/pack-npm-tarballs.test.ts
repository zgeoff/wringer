import { expect, test } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createTempDir, writeTreeFiles } from '@zgeoff/testing/fs';
import { $ } from 'bun';

async function setupTest() {
  const directory = createTempDir('pack-npm-tarballs').path;
  const repo = join(directory, 'repo');
  const tarballs = join(directory, 'tarballs');
  const output = join(directory, 'github-output');

  await writeTreeFiles(repo, {
    'package.json': JSON.stringify({ name: 'kettle-workspace', private: true }),
  });

  const scriptPath = join(import.meta.dir, 'pack-npm-tarballs.sh');

  const runPack = () =>
    $`bash ${scriptPath}`
      .cwd(repo)
      .env({ ...process.env, TARBALLS: tarballs, GITHUB_OUTPUT: output })
      .nothrow()
      .quiet();

  const readOutput = () => readFile(output, 'utf8');

  return { repo, tarballs, runPack, readOutput };
}

test('it packs each public package and lists the digest of its tarball', async () => {
  const ctx = await setupTest();

  await writeTreeFiles(ctx.repo, {
    'packages/kettle/package.json': JSON.stringify({
      name: '@acme/kettle',
      version: '1.2.3',
      scripts: { build: 'true' },
    }),
  });

  const result = await ctx.runPack();
  const output = await ctx.readOutput();
  const tarball = await Bun.file(join(ctx.tarballs, 'kettle/acme-kettle-1.2.3.tgz')).bytes();

  expect(result.exitCode).toBe(0);

  expect(output).toBe(
    `packed=${JSON.stringify([
      {
        folder: 'packages/kettle',
        name: '@acme/kettle',
        version: '1.2.3',
        file: 'kettle/acme-kettle-1.2.3.tgz',
        sha256: new Bun.CryptoHasher('sha256').update(tarball).digest('hex'),
      },
    ])}\n`,
  );
});

test('it skips a private package', async () => {
  const ctx = await setupTest();

  await writeTreeFiles(ctx.repo, {
    'packages/kettle/package.json': JSON.stringify({
      name: '@acme/kettle',
      version: '1.2.3',
      scripts: { build: 'true' },
    }),
    'packages/teapot/package.json': JSON.stringify({
      name: '@acme/teapot',
      version: '0.0.1',
      private: true,
      scripts: { build: 'true' },
    }),
  });

  const result = await ctx.runPack();
  const output = await ctx.readOutput();

  expect(result.exitCode).toBe(0);
  expect(output).not.toContain('@acme/teapot');
  expect(result.stdout.toString()).toContain('skipping @acme/teapot: private');
});
