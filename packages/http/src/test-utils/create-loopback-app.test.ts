import { expect, onTestFinished, test } from 'bun:test';
import { createLoopbackApp } from './create-loopback-app.ts';

test('it answers a request with a 200 while it runs', async () => {
  const app = createLoopbackApp();

  const response = await fetch(`${app.url}/api/cart`);

  expect(response.status).toBe(200);
});

test('it sends the start of a body on its stalled path', async () => {
  const app = createLoopbackApp();

  const response = await fetch(`${app.url}/stalled`);
  const chunk = await response.body?.getReader().read();

  expect(chunk?.value).toStrictEqual(new TextEncoder().encode('{"items":['));
});

test('it has not ended the stalled body when it stops', async () => {
  const app = createLoopbackApp();

  const response = await fetch(`${app.url}/stalled`);

  const reader = response.body?.getReader();

  await reader?.read();

  // A body the app had ended would resolve as done here, and only an open one is cut off.
  const rest = reader?.read();

  await app.stop();

  await expect(rest).rejects.toMatchObject({ code: 'ECONNRESET' });
});

test('it stops the app in the cleanup it registers, so a later cleanup finds the port refused', () => {
  const app = createLoopbackApp();

  // This hook runs after the helper's own, which the helper registered first.
  onTestFinished(async () => {
    await expect(fetch(`${app.url}/api/cart`)).rejects.toThrow(/ECONNREFUSED/u);
  });
});

test('it refuses a connection once the test stops it', async () => {
  const app = createLoopbackApp();

  await app.stop();

  await expect(fetch(`${app.url}/api/cart`)).rejects.toThrow(/ECONNREFUSED/u);
});
