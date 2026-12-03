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
    'package.json': JSON.stringify({
      name: 'kettle-workspace',
      private: true,
      workspaces: ['packages/*'],
    }),
  });

  const scriptPath = join(import.meta.dir, 'pack-npm-tarballs.ts');

  const runPack = () =>
    $`bun ${scriptPath}`
      .cwd(repo)
      .env({ ...process.env, TARBALLS: tarballs, GITHUB_OUTPUT: output })
      .nothrow()
      .quiet();

  const readOutput = () => readFile(output, 'utf8');
  const listTarball = (file: string) => $`tar -tzf ${join(tarballs, file)}`.text();

  return { repo, tarballs, outputPath: output, runPack, readOutput, listTarball };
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

test('it builds each package before it packs, so the tarball holds the built declarations', async () => {
  const ctx = await setupTest();

  await writeTreeFiles(ctx.repo, {
    'packages/kettle/package.json': JSON.stringify({
      name: '@acme/kettle',
      version: '1.2.3',
      files: ['dist'],
      scripts: { build: "mkdir -p dist && echo 'export {};' > dist/index.d.ts" },
    }),
  });

  const result = await ctx.runPack();
  const files = await ctx.listTarball('kettle/acme-kettle-1.2.3.tgz');

  expect(result.exitCode).toBe(0);
  expect(files.split('\n')).toContain('package/dist/index.d.ts');
});

test('it fails and writes no output when a package fails to build', async () => {
  const ctx = await setupTest();

  await writeTreeFiles(ctx.repo, {
    'packages/kettle/package.json': JSON.stringify({
      name: '@acme/kettle',
      version: '1.2.3',
      scripts: { build: 'exit 1' },
    }),
  });

  const result = await ctx.runPack();
  const tarballExists = await Bun.file(join(ctx.tarballs, 'kettle/acme-kettle-1.2.3.tgz')).exists();
  const outputExists = await Bun.file(ctx.outputPath).exists();

  expect(result.exitCode).not.toBe(0);
  expect(tarballExists).toBe(false);
  expect(outputExists).toBe(false);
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
