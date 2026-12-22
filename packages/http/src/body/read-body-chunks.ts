// Reads a stream to its end. A transport may hand back a body that never sees the request's abort, so
// a plain read would wait past the deadline. Cancelling the reader ends a pending read at once.
export async function readBodyChunks<Chunk>(
  stream: ReadableStream<Chunk>,
  signal: AbortSignal,
): Promise<Chunk[]> {
  signal.throwIfAborted();

  const reader = stream.getReader();
  const cancelled = Promise.withResolvers<void>();

  const cancel = (): void => {
    cancelled.resolve(reader.cancel(signal.reason));
  };

  signal.addEventListener('abort', cancel, { once: true });

  const chunks: Chunk[] = [];

  const readChunks = async (): Promise<void> => {
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      chunks.push(chunk.value);
    }
  };

  try {
    // `fetch` errors the body on the same abort, and cancelling an errored body rejects with that
    // error too. A source can also leave its cancel pending, so nothing waits for the cancel alone.
    await Promise.race([readChunks(), cancelled.promise]);

    signal.throwIfAborted();

    return chunks;
  } finally {
    signal.removeEventListener('abort', cancel);
  }
}
