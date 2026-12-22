import { ignoreRejection } from '@zgeoff/std';

// Yields each chunk until the stream ends or `signal` aborts, then lets go of the stream. A process
// that holds the other end of a pipe open would otherwise keep a read pending for good.
export async function* readStreamChunks(
  stream: ReadableStream<Uint8Array>,
  signal?: AbortSignal,
): AsyncGenerator<Uint8Array, void, undefined> {
  // An async iterator cannot be cancelled while a read is pending, so the reader is taken by hand.
  const reader = stream.getReader();

  const cancel = async (): Promise<void> => {
    try {
      await reader.cancel();
    } catch {
      // A stream that is already closed or errored has nothing left to release.
    }
  };

  const onAbort = (): void => {
    ignoreRejection(cancel(), 'cancel drops its own failure, since a closed stream holds nothing');
  };

  signal?.addEventListener('abort', onAbort, { once: true });

  if (signal?.aborted === true) {
    onAbort();
  }

  try {
    for (;;) {
      const chunk = await reader.read();

      if (chunk.done) {
        break;
      }

      yield chunk.value;
    }
  } finally {
    signal?.removeEventListener('abort', onAbort);

    await cancel();

    reader.releaseLock();
  }
}
