import { createInterface } from 'node:readline';
import type { Duplex } from 'node:stream';
import { finished } from 'node:stream/promises';
import { toWringerError } from '../to-wringer-error.ts';
import { buildPipeProof } from './build-pipe-proof.ts';
import { formatSocketLine } from './format-socket-line.ts';
import { supervisorRequestSchema } from './supervisor-request.ts';
import type { SupervisorRequest, SupervisorResponse } from './supervisor-request.ts';

export type SupervisorRequestHandler = (
  request: SupervisorRequest,
  signal: AbortSignal,
) => Promise<unknown>;

export interface SupervisorConnectionOptions {
  readonly answerRequest: SupervisorRequestHandler;

  // On a pipe, the key that answers the challenge in the caller's first line. Null for a socket,
  // where the first line is the request.
  readonly pipeKey: string | null;

  // A connection that fails, such as one the client resets, ends that connection only.
  readonly onTransportError: (error: unknown) => void;
}

// Answers the request, then ends the connection, and settles once the answer has flushed. Every
// failure is caught here. When `closing` aborts, a connection that sent no request yet ends at once,
// so it cannot keep the process alive.
export async function answerSupervisorConnection(
  connection: Duplex,
  options: SupervisorConnectionOptions,
  closing: AbortSignal,
): Promise<void> {
  let reported: unknown = null;

  // The line reader rejects with the error the connection emitted, so each is reported once.
  const fail = (error: unknown): void => {
    if (error !== reported) {
      reported = error;

      options.onTransportError(error);
    }

    connection.destroy();
  };

  // A connection error with no listener is thrown, and would end the supervisor.
  connection.on('error', fail);

  const caller = new AbortController();

  // A caller that gives up, such as at its deadline, closes the connection before the answer.
  connection.once('close', () => {
    caller.abort();
  });

  const lines = createInterface({ input: connection });

  // readline re-emits the connection's errors, also after the loop below has stopped listening,
  // such as an EPIPE once the caller left.
  lines.on('error', fail);

  let answering = false;
  let challengeKey = options.pipeKey;

  // A destroyed connection never ends the line loop, so the reader closes too.
  const endIdle = (): void => {
    if (!answering) {
      lines.close();
      connection.destroy();
    }
  };

  closing.addEventListener('abort', endIdle, { once: true });

  if (closing.aborted) {
    endIdle();
  }

  try {
    for await (const line of lines) {
      if (challengeKey !== null) {
        connection.write(`${buildPipeProof(challengeKey, line)}\n`);

        challengeKey = null;
        continue;
      }

      answering = true;

      const response = await answerLine(line, options.answerRequest, caller.signal);

      connection.end(`${response}\n`);

      await finished(connection, { readable: false });

      break;
    }
  } catch (error) {
    fail(error);
  } finally {
    closing.removeEventListener('abort', endIdle);
  }
}

// A service may return a value JSON cannot hold, such as a bigint, so the result is serialized
// inside the try and its failure reaches the caller as an error response.
async function answerLine(
  line: string,
  handle: SupervisorRequestHandler,
  signal: AbortSignal,
): Promise<string> {
  try {
    const request = supervisorRequestSchema.parse(JSON.parse(line));

    const result = await handle(request, signal);

    const response: SupervisorResponse = { ok: true, result: result ?? null };

    return formatSocketLine(response);
  } catch (error) {
    const failure = toWringerError(error);

    const response: SupervisorResponse = {
      ok: false,
      error: { code: failure.code, message: failure.message, hint: failure.hint ?? null },
    };

    return formatSocketLine(response);
  }
}
