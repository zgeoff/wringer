import { expect, test } from 'bun:test';
import { ssh } from '../host/ssh.ts';
import { createWringer } from '../registry/create-wringer.ts';
import { createTestSession } from '../test-utils/create-test-session.ts';

async function setupTest() {
  const wringer = createWringer({ name: 'shelf' })
    .target('shelf-box', {
      mode: 'attach',
      access: 'read-only',
      host: ssh({ destination: 'shelf.example' }),
      endpoints: () => ({ web: 'https://shelf.example' }),
    })
    .build();

  const shop = await createTestSession({ wringer });

  return {
    attach: () => shop.dispatch(wringer, ['attach'], {}, { ...shop.session, target: 'shelf-box' }),
  };
}

test('#attach refuses an SSH target on Windows and says to use WSL', async () => {
  const ctx = await setupTest();
  const attached = await ctx.attach();

  expect(attached.envelope.error).toStrictEqual({
    code: 'environment',
    message: 'A target over SSH needs Linux or macOS, and this is Windows.',
    hint: expect.stringContaining('WSL'),
  });
});
