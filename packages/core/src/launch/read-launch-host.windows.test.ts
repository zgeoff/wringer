import { expect, onTestFinished, test } from 'bun:test';
import { waitFor } from '@zgeoff/testing';
import invariant from 'tiny-invariant';
import { probeProcess } from '../host/probe-process.ts';

test('it ends the app when the process that launched it is killed', async () => {
  const script = [
    "import { readLaunchHost } from './read-launch-host.ts';",
    'const host = readLaunchHost();',
    "const command = [process.execPath, '-e', 'setInterval(() => {}, 1000)'];",
    'const app = host.spawnApp([...host.guard, ...command], { cwd: host.cwd, env: host.env });',
    'console.log(app.pid);',
    'await app.exited;',
  ].join('\n');

  const parent = Bun.spawn([process.execPath, '-e', script], {
    cwd: import.meta.dir,
    stdout: 'pipe',
  });

  onTestFinished(() => {
    parent.kill();
  });

  const first = await parent.stdout.getReader().read();

  const appPID = Number(new TextDecoder().decode(first.value).trim());
  const ran = probeProcess(appPID);

  parent.kill();

  await parent.exited;

  const exited = await waitFor(() => {
    invariant(!probeProcess(appPID), 'The app is still running.');

    return true;
  });

  expect({ ran, exited }).toStrictEqual({ ran: true, exited: true });
});
