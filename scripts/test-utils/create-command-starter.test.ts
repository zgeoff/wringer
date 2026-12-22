import { expect, onTestFinished, test } from 'bun:test';
import { open } from 'node:fs/promises';
import { join } from 'node:path';
import { createTempDir, readRunFolderPrefix } from '@zgeoff/testing/fs';
import type { CommandResult } from '../ci/run-command.ts';
import { runCommand } from '../ci/run-command.ts';
import { createCommandStarter } from './create-command-starter.ts';

function setupTest() {
  const folder = createTempDir('create-command-starter', { cleanup: 'manual' });
  const directory = folder.path;

  const starter = createCommandStarter(runCommand, {
    cwd: directory,
    env: { PATH: process.env['PATH'] },
  });

  onTestFinished(async () => {
    await starter.stopCommands();

    folder.remove();
  });

  return { directory, starter };
}

test('it runs a command in the given folder and returns its result', async () => {
  const ctx = setupTest();

  const result = await ctx.starter.startCommand(['sh', '-c', 'basename "$PWD"; exit 3']);

  const folderPattern = new RegExp(`^${readRunFolderPrefix('create-command-starter')}`, 'v');

  expect({ exitCode: result.exitCode, stdout: result.stdout }).toStrictEqual({
    exitCode: 3,
    stdout: expect.stringMatching(folderPattern),
  });
});

test('it stops every started command and settles once each has exited', async () => {
  const ctx = setupTest();
  const first = ctx.starter.startCommand(['sh', '-c', 'exec sleep 30']);
  const second = ctx.starter.startCommand(['sh', '-c', 'exec sleep 30']);

  await ctx.starter.stopCommands();

  const [firstResult, secondResult] = await Promise.all([first, second]);

  expect(firstResult.exitCode).toBe(143);
  expect(secondResult.exitCode).toBe(143);
});

test('it stops only the command whose own signal aborts', async () => {
  const ctx = setupTest();

  const stopping = new AbortController();

  const feedPath = join(ctx.directory, 'feed');

  await runCommand(['mkfifo', feedPath], { cwd: ctx.directory, env: {} });

  // Opened for reading too, so neither this open nor the write below waits for the command.
  const feed = await open(feedPath, 'r+');

  onTestFinished(() => feed.close());

  const stopped = ctx.starter.startCommand(['sh', '-c', 'exec sleep 30'], stopping.signal);

  const finishing = ctx.starter.startCommand([
    'sh',
    '-c',
    'read -r line < "$0"; echo "$line"',
    feedPath,
  ]);

  stopping.abort();

  const stoppedResult = await stopped;

  await feed.write('boiled\n');

  const finishedResult = await finishing;

  expect(stoppedResult.exitCode).toBe(143);
  expect([finishedResult.exitCode, finishedResult.stdout]).toStrictEqual([0, 'boiled\n']);
});

test('it settles the stop only once a stopped command has settled', async () => {
  const command = Promise.withResolvers<CommandResult>();
  const signals: (AbortSignal | undefined)[] = [];

  const starter = createCommandStarter(
    (_argv, options) => {
      signals.push(options.signal);

      return command.promise;
    },
    { cwd: '/repo', env: {} },
  );

  const running = starter.startCommand(['sleep', '30']);
  const stopping = starter.stopCommands();

  // A race against a settled promise answers whether the stop has settled by now, with no delay.
  const pending = Symbol('pending');

  const beforeSettle = await Promise.race([stopping, Promise.resolve(pending)]);

  expect(signals[0]?.aborted).toBeTrue();
  expect(beforeSettle).toBe(pending);

  command.resolve({ exitCode: 143, stdout: '', stderr: '' });

  await stopping;

  const result = await running;

  expect(result.exitCode).toBe(143);
});
