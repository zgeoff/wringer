import { expect, onTestFinished, test } from 'bun:test';
import { killProcessGroup } from './kill-process-group.ts';
import { probeProcessGroup } from './probe-process-group.ts';

test('it finds a group whose leader exited while a child of it runs on', async () => {
  const leader = Bun.spawn(['sh', '-c', 'sleep 30 >/dev/null 2>&1 &'], { detached: true });

  onTestFinished(() => {
    killProcessGroup(leader.pid);
  });

  await leader.exited;

  expect(probeProcessGroup(leader.pid)).toBeTrue();
});

test('it finds no group once its only process has exited', async () => {
  const child = Bun.spawn(['true'], { detached: true });

  await child.exited;

  expect(probeProcessGroup(child.pid)).toBeFalse();
});

test.each([
  { platform: 'linux', code: 'EPERM', alive: true },
  { platform: 'darwin', code: 'EPERM', alive: false },
  { platform: 'linux', code: 'ESRCH', alive: false },
] as const)('it reads $code on $platform as a live group: $alive', (row) => {
  const kill = () => {
    throw Object.assign(new Error(row.code), { code: row.code });
  };

  expect(probeProcessGroup(1234, { kill, platform: row.platform })).toBe(row.alive);
});
