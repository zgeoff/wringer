import { expect, test } from 'bun:test';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createTempDir, writeTreeFiles } from '@zgeoff/testing/fs';
import { $ } from 'bun';

async function setupTest() {
  const directory = createTempDir('pack-npm-tarballs').path;
  const repo = join(directory, 'repo');
  const tarballs = join(directory, 'tarballs');
  const outputPath = join(directory, 'output');

  await writeFile(outputPath, '');

  const scriptPath = join(import.meta.dir, 'pack-npm-tarballs.sh');

  // bun builds and packs for real.
  const runPack = () =>
    $`bash ${scriptPath}`
      .cwd(repo)
      .env({ ...process.env, TARBALLS: tarballs, GITHUB_OUTPUT: outputPath })
      .nothrow()
      .quiet();

  const readPacked = async (): Promise<unknown> => {
    const output = await readFile(outputPath, 'utf8');

    return JSON.parse(output.replace(/^packed=/v, ''));
  };

  const readSHA256 = async (file: string) => {
    const bytes = await readFile(join(tarballs, file));

    return new Bun.CryptoHasher('sha256').update(bytes).digest('hex');
  };

  const readTarballFiles = async (file: string) => {
    const listing = await $`tar -tzf ${join(tarballs, file)}`.quiet().text();

    return listing.split('\n');
  };

  return { repo, runPack, readPacked, readSHA256, readTarballFiles };
}

test('it builds, then packs each public package in folder order and lists its SHA-256', async () => {
  const ctx = await setupTest();

  await writeTreeFiles(ctx.repo, {
    'package.json': JSON.stringify({
      name: 'kettle-workspace',
      private: true,
      workspaces: ['packages/*'],
      scripts: { build: "bun run --filter '*' build" },
    }),
    'packages/spout/package.json': JSON.stringify({
      name: '@acme/spout',
      version: '0.2.0',
      files: ['dist'],
      scripts: { build: "mkdir -p dist && echo 'export {};' > dist/index.js" },
    }),
    'packages/kettle/package.json': JSON.stringify({ name: '@acme/kettle', version: '1.0.0' }),
    'packages/demo/package.json': JSON.stringify({ name: '@acme/demo', private: true }),
  });

  const result = await ctx.runPack();
  const packed = await ctx.readPacked();
  const spoutFiles = await ctx.readTarballFiles('spout/acme-spout-0.2.0.tgz');

  expect({ exitCode: result.exitCode, stdout: result.stdout.toString() }).toMatchObject({
    exitCode: 0,
    stdout: expect.stringContaining('skipping @acme/demo: private\n'),
  });

  expect(packed).toStrictEqual([
    {
      folder: 'packages/kettle',
      name: '@acme/kettle',
      version: '1.0.0',
      file: 'kettle/acme-kettle-1.0.0.tgz',
      sha256: await ctx.readSHA256('kettle/acme-kettle-1.0.0.tgz'),
    },
    {
      folder: 'packages/spout',
      name: '@acme/spout',
      version: '0.2.0',
      file: 'spout/acme-spout-0.2.0.tgz',
      sha256: await ctx.readSHA256('spout/acme-spout-0.2.0.tgz'),
    },
  ]);

  expect(spoutFiles).toContain('package/dist/index.js');
});
