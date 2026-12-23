import { expect, mock, onTestFinished, test } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { waitFor } from '@zgeoff/testing';
import { createTempDir } from '@zgeoff/testing/fs';
import invariant from 'tiny-invariant';
import { probeProcess } from '../host/probe-process.ts';
import { readLaunchHost } from './read-launch-host.ts';
import { startLaunch } from './start-launch.ts';

function setupTest() {
  const folder = createTempDir('start-launch-windows', { cleanup: 'manual' });

  const stack = new AsyncDisposableStack();

  onTestFinished(() => stack.disposeAsync());

  stack.defer(() => {
    folder.remove();
  });

  return {
    directory: folder.path,

    // An app is a Bun script that prints `{"port":4100}` once it is up.
    startApp: async (script: string, stop?: readonly string[]) => {
      const launch = await startLaunch({
        host: readLaunchHost(),
        plan: {
          command: [process.execPath, '-e', script],
          cwd: folder.path,
          ready: (line) => (line['port'] === 4100 ? { web: 'http://127.0.0.1:4100' } : null),
          ...(stop === undefined ? {} : { stop }),
        },
        logPath: join(folder.path, 'app.log'),
        readyTimeoutMs: 10_000,
        signal: new AbortController().signal,
        onCrash: mock<(reason: string) => void>(),
        onStopFailed: mock<(reason: string) => void>(),
        stopGraceMs: 5000,
      });

      stack.defer(async () => {
        await Promise.allSettled([launch.stop()]);
      });

      return launch;
    },
    readPID: async () => {
      const text = await readFile(join(folder.path, 'server.pid'), 'utf8');

      return Number(text);
    },
    waitForExit: (pid: number) =>
      waitFor(() => {
        invariant(!probeProcess(pid), 'The process is still running.');

        return true;
      }),
  };
}

test('it stops a server that the app started through a shell when the run stops', async () => {
  const ctx = setupTest();

  const server =
    "require('node:fs').writeFileSync('server.pid', String(process.pid)); console.log(JSON.stringify({ port: 4100 })); setInterval(() => {}, 1000);";

  await Bun.write(join(ctx.directory, 'server.js'), server);

  const launch = await ctx.startApp(
    "Bun.spawn(['cmd', '/c', process.execPath, 'server.js'], { stdio: ['ignore', 'inherit', 'inherit'] }); setInterval(() => {}, 1000);",
  );

  await launch.stop();

  const pid = await ctx.readPID();
  const exited = await ctx.waitForExit(pid);

  expect({ endpoints: launch.endpoints, exited }).toStrictEqual({
    endpoints: { web: 'http://127.0.0.1:4100' },
    exited: true,
  });
});

test('it lets an app that its stop command asked to stop save its state first', async () => {
  const ctx = setupTest();

  const app = [
    "const fs = require('node:fs');",
    'console.log(JSON.stringify({ port: 4100 }));',
    'setInterval(() => {',
    "  if (fs.existsSync('asked')) {",
    "    setTimeout(() => { fs.writeFileSync('saved', 'tills'); process.exit(0); }, 300);",
    '  }',
    '}, 20);',
  ].join('\n');

  const launch = await ctx.startApp(app, [
    process.execPath,
    '-e',
    "require('node:fs').writeFileSync('asked', '')",
  ]);

  await launch.stop();

  const saved = await readFile(join(ctx.directory, 'saved'), 'utf8');

  expect(saved).toBe('tills');
});
