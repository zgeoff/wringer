import { expect, test } from 'bun:test';
import { buildBrokenBody } from './build-broken-body.ts';

test('it fails a read with the reason', async () => {
  const reader = buildBrokenBody('{"items":[', 'the connection dropped').getReader();

  await expect(reader.read()).rejects.toThrowWithMessage(Error, 'the connection dropped');
});

test('it fails the whole body with the reason when read to the end', async () => {
  const body = new Response(buildBrokenBody('{"items":[', 'the connection dropped'));

  await expect(body.text()).rejects.toThrowWithMessage(Error, 'the connection dropped');
});
