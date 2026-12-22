import { readStreamLineBatches } from './read-stream-line-batches.ts';

export { streamLineCapChars } from './read-stream-line-batches.ts';

export async function* readStreamLines(
  stream: ReadableStream<Uint8Array>,
  signal?: AbortSignal,
): AsyncGenerator<string, void, undefined> {
  for await (const batch of readStreamLineBatches(stream, signal)) {
    yield* batch;
  }
}
