import { chmod } from 'node:fs/promises';
import { createServer } from 'node:net';
import type { Socket } from 'node:net';
import { createBackgroundWork } from '@zgeoff/std';
import { removeFile } from '../file-system/remove-file.ts';
import { WringerError } from '../wringer-error.ts';
import { answerSupervisorConnection } from './answer-supervisor-connection.ts';
import type { SupervisorConnectionOptions } from './answer-supervisor-connection.ts';

export interface SupervisorSocketOptions extends SupervisorConnectionOptions {
  readonly path: string;
}

export interface SupervisorSocket {
  // Stops taking connections, ends each one that sent no request, and settles once every answer
  // has flushed, or after `graceMs`, when it destroys each connection still open: a service call
  // that never settles would otherwise hold the process open.
  readonly close: (graceMs: number) => Promise<void>;
}

// The socket's folder is owner-only already; the socket itself is too before the first request.
export async function listenSupervisorSocket(
  options: SupervisorSocketOptions,
): Promise<SupervisorSocket> {
  await removeFile(options.path);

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
      answerSupervisorConnection(connection, options, closing),
    );
  });

  const listening = Promise.withResolvers<undefined>();

  server.once('error', listening.reject);

  server.listen(options.path, () => {
    listening.resolve(undefined);
  });

  await listening.promise;
  await chmod(options.path, 0o600);

  return {
    close: async (graceMs) => {
      server.close();

      const stopped = await answers.stop(graceMs);

      if (stopped.unfinished.length > 0) {
        options.onTransportError(
          new WringerError('timeout', {
            message: `It closed before this work ended: ${stopped.unfinished.join(', ')}.`,
          }),
        );
      }

      for (const connection of connections) {
        connection.destroy();
      }
    },
  };
}
