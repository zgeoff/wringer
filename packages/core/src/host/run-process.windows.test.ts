import { expect, onTestFinished, test } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { waitFor } from '@zgeoff/testing';
import { createTempDir } from '@zgeoff/testing/fs';
import invariant from 'tiny-invariant';
import { probeProcess } from './probe-process.ts';
import { runProcess } from './run-process.ts';

function setupTest() {
  const folder = createTempDir('run-process-windows', { cleanup: 'manual' });

  onTestFinished(() => {
    folder.remove();
  });

  return {
    directory: folder.path,
    readPID: () =>
      waitFor(async () => {
        const text = await readFile(join(folder.path, 'server.pid'), 'utf8');

        invariant(text !== '', 'The server has not written its ID yet.');

        return Number(text);
      }),
    waitForExit: (pid: number) =>
      waitFor(() => {
        invariant(!probeProcess(pid), 'The process is still running.');

        return true;
      }),
  };
}

test('it stops a server the command started through a shell when the signal aborts', async () => {
  const ctx = setupTest();

  const stop = new AbortController();

  await Bun.write(
    join(ctx.directory, 'server.js'),
    "require('node:fs').writeFileSync('server.pid', String(process.pid)); setInterval(() => {}, 1000);",
  );

  const running = Promise.allSettled([
    runProcess({
      argv: ['cmd', '/c', process.execPath, 'server.js'],
      cwd: ctx.directory,
      signal: stop.signal,
    }),
  ]);

  const pid = await ctx.readPID();

  stop.abort();

  const [outcome] = await running;
  const exited = await ctx.waitForExit(pid);

  expect({ outcome, exited }).toStrictEqual({
    outcome: { status: 'rejected', reason: expect.objectContaining({ code: 'timeout' }) },
    exited: true,
  });
});
