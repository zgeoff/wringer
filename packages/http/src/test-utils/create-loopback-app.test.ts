import { expect, onTestFinished, test } from 'bun:test';
import { createLoopbackApp } from './create-loopback-app.ts';

test('it answers a request with a 200 while it runs', async () => {
  const app = createLoopbackApp();

  const response = await fetch(`${app.url}/api/cart`);

  expect(response.status).toBe(200);
});

test('it sends the start of a body on its stalled path, then nothing', async () => {
  const app = createLoopbackApp();

  const response = await fetch(`${app.url}/stalled`);
  const chunk = await response.body?.getReader().read();

  expect(new TextDecoder().decode(chunk?.value)).toBe('{"items":[');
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
