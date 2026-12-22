import { onTestFinished } from 'bun:test';
import { buildStalledBody } from './build-stalled-body.ts';

export interface LoopbackApp {
  readonly url: string;
  readonly stop: () => Promise<void>;
}

// An app on a loopback port that answers until the test stops it: `/stalled` with headers and part
// of a body that never ends, and every other path with an empty 200. After the stop, nothing listens
// on the port, so a request there is refused.
export function createLoopbackApp(): LoopbackApp {
  const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: answer });

  onTestFinished(() => server.stop(true));

  return { url: server.url.origin, stop: () => server.stop(true) };
}

function answer(request: Request): Response {
  return new URL(request.url).pathname === '/stalled'
    ? new Response(buildStalledBody('{"items":['))
    : new Response();
}
