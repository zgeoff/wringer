// Reads a stream to its end. A transport may hand back a body that never sees the request's abort, so
// a plain read would wait past the deadline. Cancelling the reader ends a pending read at once.
export async function readBodyChunks<Chunk>(
  stream: ReadableStream<Chunk>,
  signal: AbortSignal,
): Promise<Chunk[]> {
  signal.throwIfAborted();

  const reader = stream.getReader();

  // `fetch` errors the body on the same abort, and cancelling an errored body rejects. The read
  // below throws that error, so the cancel's copy of it is ignored.
  const cancel = (): void => {
    void Promise.allSettled([reader.cancel(signal.reason)]);
  };

  signal.addEventListener('abort', cancel, { once: true });

  try {
    const chunks: Chunk[] = [];

    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      chunks.push(chunk.value);
    }

    signal.throwIfAborted();

    return chunks;
  } finally {
    signal.removeEventListener('abort', cancel);
  }
}
