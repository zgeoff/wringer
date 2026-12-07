import { expect, onTestFinished, test } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buildEnvelope } from '@wringer/core';
import { waitFor } from '@zgeoff/testing';
import { createTempDir } from '@zgeoff/testing/fs';
import invariant from 'tiny-invariant';
import { probeProcess } from '../../../core/src/host/probe-process.ts';
import { createCleanupRegistry } from './create-cleanup-registry.ts';
import { createCLIRunner } from './create-cli-runner.ts';
import { readPIDFile } from './read-pid-file.ts';

function setupTest() {
  const directory = createTempDir('cli-runner').path;
  const script = join(directory, 'cli.ts');
  const cleanups = createCleanupRegistry();

  onTestFinished(() => {
    cleanups.runAll();
  });

  return {
    directory,
    runner: createCLIRunner({ script, cwd: directory, onCleanup: cleanups.register }),
    runWithEnv: (env: Readonly<Record<string, string>>, ...argv: readonly string[]) =>
      createCLIRunner({ script, cwd: directory, env, onCleanup: cleanups.register }).runToEnd(
        argv,
        3000,
      ),
    writeScript: (source: string) => writeFile(script, source),
    runCleanups: () => {
      cleanups.runAll();
    },
    readPID: (path: string) => readPIDFile(path),
  };
}

test('it returns the exit code and the envelope the CLI printed', async () => {
  const ctx = setupTest();

  const envelope = buildEnvelope({
    command: 'restock',
    target: null,
    instance: null,
    feature: null,
    sha: null,
    durationMs: 3,
    data: null,
    evidence: [],
    cursors: {},
    warnings: [],
    truncatedPath: null,
    error: null,
  });

  await ctx.writeScript(
    `console.log(${JSON.stringify(JSON.stringify(envelope))});\nprocess.exitCode = 2;\n`,
  );

  const result = await ctx.runner.run('restock');

  expect(result).toStrictEqual({ exitCode: 2, events: [], envelope, errors: [] });
});

test('it stops the process group a run left behind in the cleanup it registers', async () => {
  const ctx = setupTest();

  const envelope = buildEnvelope({
    command: 'restock',
    target: null,
    instance: null,
    feature: null,
    sha: null,
    durationMs: 3,
    data: null,
    evidence: [],
    cursors: {},
    warnings: [],
    truncatedPath: null,
    error: null,
  });

  const pidPath = join(ctx.directory, 'sleep.pid');

  await ctx.writeScript(
    [
      "const child = Bun.spawn(['sleep', '60'], { stdio: ['ignore', 'ignore', 'ignore'] });",
      `await Bun.write(${JSON.stringify(pidPath)}, String(child.pid));`,
      'child.unref();',
      `console.log(${JSON.stringify(JSON.stringify(envelope))});`,
      '',
    ].join('\n'),
  );

  await ctx.runner.run('restock');

  const pid = await ctx.readPID(pidPath);

  ctx.runCleanups();

  const stopped = await waitFor(() => {
    invariant(!probeProcess(pid), 'The CLI is still running.');

    return true;
  });

  expect(stopped).toBe(true);
});

test('it reads the envelope of a CLI that writes more to stderr than a pipe holds', async () => {
  const ctx = setupTest();

  const envelope = buildEnvelope({
    command: 'restock',
    target: null,
    instance: null,
    feature: null,
    sha: null,
    durationMs: 3,
    data: null,
    evidence: [],
    cursors: {},
    warnings: [],
    truncatedPath: null,
    error: null,
  });

  await ctx.writeScript(
    [
      String.raw`await Bun.write(Bun.stderr, 'shelf warning\n'.repeat(20_000));`,
      `console.log(${JSON.stringify(JSON.stringify(envelope))});`,
      '',
    ].join('\n'),
  );

  const result = await ctx.runner.run('restock');

  expect(result).toStrictEqual({ exitCode: 0, events: [], envelope, errors: [] });
});

test.each(['stdout', 'stderr'])(
  'it lets a CLI run to its end when it writes more to %s than a pipe holds',
  async (stream) => {
    const ctx = setupTest();
    const donePath = join(ctx.directory, 'done');

    await ctx.writeScript(
      [
        `await Bun.write(Bun.${stream}, 'shelf warning\\n'.repeat(20_000));`,
        `await Bun.write(${JSON.stringify(donePath)}, 'done');`,
        '',
      ].join('\n'),
    );

    await ctx.runner.runToEnd(['down'], 3000);

    const done = await Bun.file(donePath).exists();

    expect(done).toBe(true);
  },
);

test('it starts the CLI with the environment it is given', async () => {
  const ctx = setupTest();
  const shelfPath = join(ctx.directory, 'shelf');

  await ctx.writeScript(
    `await Bun.write(${JSON.stringify(shelfPath)}, process.env.SHELF ?? '');\n`,
  );

  await ctx.runWithEnv({ SHELF: 'top' }, 'restock');

  const shelf = await Bun.file(shelfPath).text();

  expect(shelf).toBe('top');
});

test('it ends a CLI that runs past the deadline of a run to its end', async () => {
  const ctx = setupTest();

  await ctx.writeScript('await Bun.sleep(60_000);\n');

  const startedMs = performance.now();

  await ctx.runner.runToEnd(['down'], 100);

  expect(performance.now() - startedMs).toBeLessThan(5000);
});
