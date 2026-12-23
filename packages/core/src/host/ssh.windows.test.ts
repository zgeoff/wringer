import { expect, test } from 'bun:test';
import { ssh } from './ssh.ts';

test('it refuses a run on Windows before it starts ssh', async () => {
  const host = ssh({ destination: 'shop.example', binary: 'no-such-ssh' });

  await expect(host.run({ argv: ['uptime'], access: 'read-write' })).rejects.toMatchObject({
    code: 'environment',
    hint: expect.stringContaining('WSL'),
  });
});

test('it refuses a follow on Windows before it starts ssh', async () => {
  const host = ssh({ destination: 'shop.example', binary: 'no-such-ssh' });

  await expect(
    host.follow({
      argv: ['tail', '-F', 'app.log'],
      access: 'read-write',
      signal: new AbortController().signal,
      onLine: () => {},
    }),
  ).rejects.toMatchObject({ code: 'environment', hint: expect.stringContaining('WSL') });
});
