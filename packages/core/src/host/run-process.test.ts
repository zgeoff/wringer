import { expect, onTestFinished, test } from 'bun:test';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createTempDir } from '@zgeoff/testing/fs';
import { createSetsid } from '../test-utils/create-setsid.ts';
import { killProcessGroup } from './kill-process-group.ts';
import { runProcess } from './run-process.ts';

test('it returns the exit code and output of a command, with stdin passed in', async () => {
  const result = await runProcess({
    argv: ['sh', '-c', 'cat; echo oops >&2; exit 3'],
    stdin: 'select 1;',
  });

  expect(result).toStrictEqual({ exitCode: 3, stdout: 'select 1;', stderr: 'oops\n' });
});

test('it finds a relative command in the folder it runs in', async () => {
  const folder = createTempDir('run-process').path;

  await writeFile(join(folder, 'greet'), '#!/bin/sh\necho hello\n', { mode: 0o755 });

  const result = await runProcess({ argv: ['./greet'], cwd: folder });

  expect(result).toStrictEqual({ exitCode: 0, stdout: 'hello\n', stderr: '' });
});

test('it fails with an environment error when the folder to run in does not exist', async () => {
  await expect(
    runProcess({ argv: ['true'], cwd: join(import.meta.dir, 'no-such-folder') }),
  ).rejects.toMatchObject({ code: 'environment' });
});

test('it fails with an environment error for a command that is not on the PATH', async () => {
  await expect(runProcess({ argv: ['wringer-no-such-command'] })).rejects.toMatchObject({
    code: 'environment',
  });
});

test('it fails with a timeout error when the signal aborts the command', async () => {
  await expect(
    runProcess({ argv: ['sleep', '5'], signal: AbortSignal.timeout(50) }),
  ).rejects.toMatchObject({ code: 'timeout' });
});

test('it stops a child the command started when the signal aborts', async () => {
  const startedMs = performance.now();

  const failed = await runProcess({
    argv: ['sh', '-c', 'sleep 30; echo late'],
    signal: AbortSignal.timeout(50),
  }).catch((error: unknown) => error);

  expect({ failed, fast: performance.now() - startedMs < 2000 }).toStrictEqual({
    failed: expect.objectContaining({ code: 'timeout' }),
    fast: true,
  });
});

test('it lets the calling process exit at the deadline though a daemon the command left holds its output', async () => {
  const folder = createTempDir('run-process').path;

  const setsid = await createSetsid(folder);

  const pidPath = join(folder, 'daemon.pid');

  const argv = [
    'sh',
    '-c',
    `"$1" sh -c 'echo $$ > "$1"; exec sleep 10' daemon "$0" &`,
    pidPath,
    setsid,
  ];

  const script = [
    "import { runProcess } from './run-process.ts';",
    `const request = { argv: ${JSON.stringify(argv)}, signal: AbortSignal.timeout(500) };`,
    'await runProcess(request).catch((error) => console.log(error.code));',
  ].join('\n');

  const caller = Bun.spawn([process.execPath, '--eval', script], {
    cwd: import.meta.dir,
    stdout: 'pipe',
    stderr: 'inherit',

    // The daemon sleeps 10 s, so a caller that exits before this limit let go of its pipes.
    timeout: 4000,
  });

  onTestFinished(() => {
    caller.kill();
  });

  const [output] = await Promise.all([new Response(caller.stdout).text(), caller.exited]);
  const pidText = await readFile(pidPath, 'utf8');

  killProcessGroup(Number(pidText));

  expect({ output, signal: caller.signalCode }).toStrictEqual({
    output: 'timeout\n',
    signal: null,
  });
});

test('it fails with a timeout error when the signal fired before the command started', async () => {
  await expect(runProcess({ argv: ['true'], signal: AbortSignal.abort() })).rejects.toMatchObject({
    code: 'timeout',
  });
});

test('it fails with a usage error for an empty argv', async () => {
  await expect(runProcess({ argv: [] })).rejects.toMatchObject({ code: 'usage' });
});
