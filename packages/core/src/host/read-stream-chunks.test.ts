import { expect, test } from 'bun:test';
import { buildChunkStream } from '../test-utils/build-chunk-stream.ts';
import { readStreamChunks } from './read-stream-chunks.ts';

test('it yields each chunk and leaves the stream unlocked', async () => {
  const stream = buildChunkStream(['pear', 'plum']);

  const chunks = await Array.fromAsync(readStreamChunks(stream));

  const texts = chunks.map((chunk) => new TextDecoder().decode(chunk));

  expect({ texts, locked: stream.locked }).toStrictEqual({
    texts: ['pear', 'plum'],
    locked: false,
  });
});

test('it ends at once, and cancels the stream, when the signal aborted already', async () => {
  const cancelled = Promise.withResolvers<string>();

  const stream = new ReadableStream<Uint8Array>({
    cancel: () => {
      cancelled.resolve('cancelled');
    },
  });

  const chunks = await Array.fromAsync(readStreamChunks(stream, AbortSignal.abort()));

  expect({ chunks, stream: await cancelled.promise }).toStrictEqual({
    chunks: [],
    stream: 'cancelled',
  });
});
