import { setImmediate } from 'node:timers/promises';

// A body that Bun's server sends in chunks, with no `content-length`. The server measures a stream
// that ends at once, so this one waits a turn before each chunk and before its end.
export function buildChunkedBody(chunks: readonly Uint8Array[]): ReadableStream<Uint8Array> {
  const pending = [...chunks];

  return new ReadableStream({
    pull: async (controller) => {
      await setImmediate();

      const chunk = pending.shift();

      if (chunk === undefined) {
        controller.close();
      } else {
        controller.enqueue(chunk);
      }
    },
  });
}
