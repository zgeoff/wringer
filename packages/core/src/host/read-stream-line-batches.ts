import { readStreamChunks } from './read-stream-chunks.ts';

export const streamLineCapChars = 64 * 1024;

// Yields the whole lines of each chunk together, so a caller handles them in one step. A line longer
// than the cap keeps its first characters, so a source that prints no newline cannot grow the buffer
// without bound. Aborting `signal` lets go of the stream and keeps the lines read so far.
export async function* readStreamLineBatches(
  stream: ReadableStream<Uint8Array>,
  signal?: AbortSignal,
): AsyncGenerator<readonly string[], void, undefined> {
  const decoder = new TextDecoder();

  let pending = '';

  for await (const chunk of readStreamChunks(stream, signal)) {
    const lines = `${pending}${decoder.decode(chunk, { stream: true })}`.split('\n');

    pending = (lines.pop() ?? '').slice(0, streamLineCapChars);

    if (lines.length > 0) {
      yield lines.map((line) => line.slice(0, streamLineCapChars));
    }
  }

  pending = `${pending}${decoder.decode()}`.slice(0, streamLineCapChars);

  if (pending !== '') {
    yield [pending];
  }
}
