import { randomUUID } from 'node:crypto';
import { createConnection } from 'node:net';
import { createInterface } from 'node:readline';
import { isErrorCode } from '../is-error-code.ts';
import { WringerError } from '../wringer-error.ts';
import { buildPipeProof } from './build-pipe-proof.ts';
import { formatSocketLine } from './format-socket-line.ts';
import { readSupervisorAddress } from './read-supervisor-address.ts';
import type { SupervisorAddress } from './read-supervisor-address.ts';
import { supervisorResponseSchema } from './supervisor-request.ts';
import type { SupervisorRequest } from './supervisor-request.ts';

export interface SupervisorCall {
  readonly socket: string;
  readonly request: SupervisorRequest;
  readonly signal: AbortSignal;
}

// The longest a call waits for the supervisor's answer once the caller's signal aborts.
export const supervisorCancelWaitMs = 2000;

export interface CallSupervisorOptions {
  readonly cancelWaitMs?: number;
}

export async function callSupervisor(
  call: SupervisorCall,
  options: CallSupervisorOptions = {},
): Promise<unknown> {
  const line = await exchangeLine(call, options.cancelWaitMs ?? supervisorCancelWaitMs);

  const response = supervisorResponseSchema.parse(JSON.parse(line));

  if (!response.ok) {
    throw new WringerError(response.error.code, {
      message: response.error.message,
      ...(response.error.hint === null ? {} : { hint: response.error.hint }),
    });
  }

  return response.result;
}

async function exchangeLine(call: SupervisorCall, cancelWaitMs: number): Promise<string> {
  const address = await readAddress(call.socket);

  // An abort that came before the listener never fires it, so a late call would still run.
  if (call.signal.aborted) {
    throw buildLateError();
  }

  const connection = createConnection({ path: address.path });
  const lines = createInterface({ input: connection });
  const reply = Promise.withResolvers<string>();
  let giveUp: ReturnType<typeof setTimeout> | undefined;

  // The supervisor cancels the call itself before the caller's deadline, and its answer tells the
  // caller the cancelled work has stopped, so the caller waits a bounded time for that answer.
  const onAbort = (): void => {
    giveUp = setTimeout(() => {
      connection.destroy();

      const failure =
        call.request.deadlineAt === undefined
          ? buildLateError()
          : buildUnconfirmedError(cancelWaitMs);

      reply.reject(failure);
    }, cancelWaitMs);
  };

  call.signal.addEventListener('abort', onAbort, { once: true });

  // readline re-emits its input's errors, so both need a listener.
  connection.on('error', (error) => {
    reply.reject(toConnectionError(error));
  });

  lines.on('error', (error) => {
    reply.reject(toConnectionError(error));
  });

  const sendRequest = (): void => {
    connection.write(`${formatSocketLine(call.request)}\n`);
  };

  const handshake = address.pipeKey === null ? null : buildHandshake(address.pipeKey);
  let awaitedProof = handshake?.proof ?? null;

  // On a pipe, the request goes out only once the supervisor has proved that it is this run's.
  lines.on('line', (line) => {
    if (awaitedProof === null) {
      reply.resolve(line);
    } else if (line !== awaitedProof) {
      reply.reject(buildUnreachableError('another program answers on its pipe'));
    } else if (call.signal.aborted) {
      reply.reject(buildLateError());
    } else {
      awaitedProof = null;

      sendRequest();
    }
  });

  lines.once('close', () => {
    reply.reject(new WringerError('environment', { message: 'The supervisor closed the socket.' }));
  });

  if (handshake === null) {
    sendRequest();
  } else {
    connection.write(`${handshake.challenge}\n`);
  }

  try {
    return await reply.promise;
  } finally {
    clearTimeout(giveUp);

    call.signal.removeEventListener('abort', onAbort);
    lines.close();
    connection.destroy();
  }
}

// A run whose address file is gone has no supervisor, as one whose socket is gone.
async function readAddress(socket: string): Promise<SupervisorAddress> {
  try {
    return await readSupervisorAddress(socket);
  } catch (error) {
    throw error instanceof Error ? toConnectionError(error) : error;
  }
}

function toConnectionError(error: Error): WringerError {
  const dead = isErrorCode(error, 'ECONNREFUSED') || isErrorCode(error, 'ENOENT');
  const code = dead ? 'not-running' : 'environment';

  return buildUnreachableError(error.message, code);
}

// A pipe's name belongs to the supervisor for as long as it lives, so a program with another answer
// means the supervisor is gone.
function buildUnreachableError(
  reason: string,
  code: 'not-running' | 'environment' = 'not-running',
): WringerError {
  return new WringerError(code, {
    message: `The run's supervisor is not reachable: ${reason}`,
    hint: 'Run `up --restart`, or `attach` again, to start a new run.',
  });
}

function buildLateError(): WringerError {
  return new WringerError('timeout', { message: 'The supervisor did not answer in time.' });
}

// A timeout tells the caller the cancelled work stopped, so a cancel the supervisor never answered
// fails with an environment error.
export function buildUnconfirmedError(cancelWaitMs = supervisorCancelWaitMs): WringerError {
  return new WringerError('environment', {
    message: `The run's supervisor did not confirm within ${cancelWaitMs} ms that the cancelled call stopped, so its work may still run.`,
    hint: 'Run `up --restart` to start a new run.',
  });
}

interface Handshake {
  readonly challenge: string;
  readonly proof: string;
}

function buildHandshake(key: string): Handshake {
  const challenge = randomUUID();

  return { challenge, proof: buildPipeProof(key, challenge) };
}
