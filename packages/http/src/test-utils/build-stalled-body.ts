export function buildStalledBody(prefix: string | Uint8Array): ReadableStream<Uint8Array> {
  const bytes = typeof prefix === 'string' ? new TextEncoder().encode(prefix) : prefix;

  return new ReadableStream({
    start: (controller) => {
      controller.enqueue(bytes);
    },
  });
}
