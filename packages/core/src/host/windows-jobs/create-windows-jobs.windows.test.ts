import { expect, onTestFinished, test } from 'bun:test';
import { waitFor } from '@zgeoff/testing';
import invariant from 'tiny-invariant';
import { probeProcess } from '../probe-process.ts';
import { createWindowsJobs } from './create-windows-jobs.ts';
import type { WindowsJobOptions } from './create-windows-jobs.ts';

function setupTest() {
  const jobs = createWindowsJobs();
  const serverScript = 'setInterval(() => {}, 1000)';

  return {
    jobs,

    // Starts a program that starts a server through a shell, prints the server's ID, and then exits
    // or runs on. The shell exits either way, so no process links the server to the program.
    startTree: async (last: 'exits' | 'runs on', options: WindowsJobOptions) => {
      const inner = `Bun.spawn([process.execPath, '-e', '${serverScript}'], { detached: true, stdio: ['ignore', 'ignore', 'ignore'] })`;

      const script = [
        `const server = ${inner};`,
        'server.unref();',
        'console.log(server.pid);',
        last === 'exits' ? 'process.exit(0);' : serverScript,
      ].join('\n');

      const child = Bun.spawn([process.execPath, '-e', script], { stdout: 'pipe' });

      jobs.open(child.pid, options);

      const first = await child.stdout.getReader().read();

      const serverPID = Number(new TextDecoder().decode(first.value).trim());

      onTestFinished(() => {
        if (probeProcess(serverPID)) {
          process.kill(serverPID);
        }
      });

      return { child, serverPID };
    },
    waitForExit: (pid: number) =>
      waitFor(() => {
        invariant(!probeProcess(pid), 'The process is still running.');

        return true;
      }),
  };
}

test('it ends a child and the server that the child started', async () => {
  const ctx = setupTest();

  const tree = await ctx.startTree('runs on', { endsWithOwner: false });

  ctx.jobs.kill(tree.child.pid);

  await tree.child.exited;

  const exited = await ctx.waitForExit(tree.serverPID);

  expect(exited).toBeTrue();
});

test('it still ends the server after the child that started it has exited', async () => {
  const ctx = setupTest();

  const tree = await ctx.startTree('exits', { endsWithOwner: false });

  await tree.child.exited;

  const ranOn = ctx.jobs.probe(tree.child.pid);

  ctx.jobs.kill(tree.child.pid);

  const exited = await ctx.waitForExit(tree.serverPID);

  expect({ ranOn, exited }).toStrictEqual({ ranOn: true, exited: true });
});

test('it finds no process once the whole job has ended', async () => {
  const ctx = setupTest();

  const tree = await ctx.startTree('runs on', { endsWithOwner: false });

  ctx.jobs.kill(tree.child.pid);

  const ended = await waitFor(() => {
    invariant(!ctx.jobs.probe(tree.child.pid), 'The job still holds a process.');

    return true;
  });

  expect(ended).toBeTrue();
});

test('it leaves the server running when it closes a job that does not end with its owner', async () => {
  const ctx = setupTest();

  const tree = await ctx.startTree('exits', { endsWithOwner: false });

  await tree.child.exited;

  ctx.jobs.close(tree.child.pid);
  ctx.jobs.kill(tree.child.pid);

  expect(probeProcess(tree.serverPID)).toBeTrue();
});

test('it ends the server when it closes a job that ends with its owner', async () => {
  const ctx = setupTest();

  const tree = await ctx.startTree('exits', { endsWithOwner: true });

  await tree.child.exited;

  ctx.jobs.close(tree.child.pid);

  const exited = await ctx.waitForExit(tree.serverPID);

  expect(exited).toBeTrue();
});

test('it does nothing for a child it never opened', () => {
  const ctx = setupTest();

  ctx.jobs.kill(process.pid);

  expect(ctx.jobs.probe(process.pid)).toBeFalse();
});
