import { expect, test } from 'bun:test';
import { startStubServer } from '@zgeoff/testing/server';
import { bodyEncoders } from './body-encoders.ts';

test.each(bodyEncoders)('it encodes a $name body that fetch decodes', async (encoder) => {
  const server = startStubServer(
    () =>
      new Response(encoder.encode('blue mug'), {
        headers: { 'content-encoding': encoder.encoding },
      }),
  );

  const response = await fetch(server.url);
  const text = await response.text();

  expect(text).toBe('blue mug');
});
