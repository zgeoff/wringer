import { expect, test } from 'bun:test';
import { findSSHRefusal } from './find-ssh-refusal.ts';

test.each(['linux', 'darwin'] as const)('it refuses nothing on %s', (platform) => {
  expect(findSSHRefusal(platform)).toBeNull();
});

test('it refuses on win32 with an environment error that says where to run the command', () => {
  expect(findSSHRefusal('win32')).toMatchObject({
    code: 'environment',
    message: expect.stringContaining('needs Linux or macOS'),
    hint: expect.stringContaining('WSL'),
  });
});
