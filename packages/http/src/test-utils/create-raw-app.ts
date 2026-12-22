import { onTestFinished } from 'bun:test';

// An app on a loopback port that answers each request with the exact text `answer` returns, then
// closes the connection. Bun's server rewrites some headers, such as a `content-length` of `00`.
export function createRawApp(answer: () => string): { readonly url: string } {
  const server = Bun.listen({
    hostname: '127.0.0.1',
    port: 0,
    socket: {
      data: (socket) => {
        socket.end(answer());
      },
    },
  });

  onTestFinished(() => {
    server.stop(true);
  });

  return { url: `http://127.0.0.1:${server.port}` };
}
