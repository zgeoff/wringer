import { randomUUID } from 'node:crypto';
import { chmod, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import type { Socket } from 'node:net';
import { createBackgroundWork } from '@zgeoff/std';
import { removeFile } from '../file-system/remove-file.ts';
import { answerSupervisorConnection } from './answer-supervisor-connection.ts';
import type { SupervisorConnectionOptions } from './answer-supervisor-connection.ts';
import { buildPipeAddress } from './build-pipe-address.ts';

export interface SupervisorSocketOptions extends Omit<SupervisorConnectionOptions, 'pipeKey'> {
  readonly path: string;

  // Takes a label for each answer that a close is about to cut off.
  readonly onUnfinished: (labels: readonly string[]) => void;
}

export interface SupervisorSocket {
  // Stops taking connections, ends each one that sent no request, and waits for every answer to flush.
  // After `graceMs` it reports each unfinished answer, then destroys each connection still open, as a
  // service call that never settles would hold the process open.
  readonly close: (graceMs: number) => Promise<void>;
}

// The socket's folder is owner-only already; the socket itself is too before the first request. On
// Windows only the owner, SYSTEM and administrators can write to the pipe, by its default access list.
export async function listenSupervisorSocket(
  options: SupervisorSocketOptions,
): Promise<SupervisorSocket> {
  await removeFile(options.path);

  const address =
    process.platform === 'win32' ? buildPipeAddress(randomUUID(), randomUUID()) : null;

  const connections = new Set<Socket>();

  const answers = createBackgroundWork({
    onError: (error) => {
      options.onTransportError(error);
    },
  });

  const server = createServer((connection) => {
    // A connection stays open after its answer until the client closes its side, so it is tracked
    // until it closes.
    connections.add(connection);

    connection.once('close', () => {
      connections.delete(connection);
    });

    answers.run('answer a supervisor connection', (closing) =>
      answerSupervisorConnection(
        connection,
        { ...options, pipeKey: address?.key ?? null },
        closing,
      ),
    );
  });

  const listening = Promise.withResolvers<undefined>();

  server.once('error', listening.reject);

  server.listen(address?.pipe ?? options.path, () => {
    listening.resolve(undefined);
  });

  await listening.promise;

  try {
    if (address !== null) {
      await writeFile(options.path, JSON.stringify(address));
    }

    await chmod(options.path, 0o600);
  } catch (error) {
    // The caller gets `close` only once this returns, and an open server or connection keeps the
    // process alive.
    server.close();

    destroyAll(connections);
    throw error;
  }

  return {
    close: async (graceMs) => {
      server.close();

      const stopped = await answers.stop(graceMs);

      try {
        if (stopped.unfinished.length > 0) {
          options.onUnfinished(stopped.unfinished);
        }
      } finally {
        destroyAll(connections);
      }
    },
  };
}

function destroyAll(connections: Iterable<Socket>): void {
  for (const connection of connections) {
    connection.destroy();
  }
}
