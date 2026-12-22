import { expect, test } from 'bun:test';
import { readBodyChunks } from './read-body-chunks.ts';

test('it ends at the abort when the source never finishes its cancel', async () => {
  const deadline = new AbortController();

  const never = Promise.withResolvers<void>();

  const stream = new ReadableStream<string>({
    start: (controller) => {
      controller.enqueue('first');
    },
    cancel: () => never.promise,
  });

  const reading = readBodyChunks(stream, deadline.signal);

  deadline.abort(new Error('the request ran out of time'));

  await expect(reading).rejects.toThrow('the request ran out of time');
});

test('it returns a body it read to the end when the abort comes just after', async () => {
  const deadline = new AbortController();

  const stream = new ReadableStream<string>({
    start: (controller) => {
      controller.enqueue('whole');
      controller.close();
    },
  });

  const reading = readBodyChunks(stream, deadline.signal);

  // The read takes two turns to reach the end of the stream, and the abort lands right after them.
  await Promise.resolve();
  await Promise.resolve();

  deadline.abort(new Error('the request ran out of time'));

  await expect(reading).resolves.toStrictEqual(['whole']);
});
