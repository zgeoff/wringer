import { expect, test } from 'bun:test';
import { startStubServer } from '@zgeoff/testing/server';
import { buildChunkedBody } from './build-chunked-body.ts';

test.each([
  { name: 'two chunks', chunks: [Buffer.from('blue '), Buffer.from('mug')], text: 'blue mug' },
  { name: 'no chunks', chunks: [], text: '' },
])('it makes a server send $name with no content length', async (row) => {
  const server = startStubServer(() => new Response(buildChunkedBody(row.chunks)));

  const response = await fetch(server.url);
  const text = await response.text();

  expect({
    text,
    length: response.headers.get('content-length'),
    framing: response.headers.get('transfer-encoding'),
  }).toStrictEqual({ text: row.text, length: null, framing: 'chunked' });
});
