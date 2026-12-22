import { isRecord } from '@zgeoff/std';
import type { RunView } from '../state/build-run-view.ts';
import { supervisorServiceName } from '../supervisor/supervisor-request.ts';
import type { SupervisorPort } from '../types.ts';
import { WringerError } from '../wringer-error.ts';

// `stopping` only for a ping: the run is past its working life, and its log may not say so yet.
export type SupervisorReach = 'answered' | 'stopping' | 'gone';

// `gone` only when nothing listens on the run's socket, or the run never got one. A call that times
// out or fails in any other way may still reach a live supervisor later, so it rejects, and the
// caller leaves the run as it is.
export async function callRunSupervisor(
  supervisor: SupervisorPort,
  run: RunView,
  method: 'ping' | 'stop',
  signal: AbortSignal,
): Promise<SupervisorReach> {
  if (run.supervisor === null) {
    return 'gone';
  }

  try {
    const answer = await supervisor.call({
      socket: run.supervisor.socket,
      request: { service: supervisorServiceName, method, args: null },
      signal,
    });

    return isStopping(answer) ? 'stopping' : 'answered';
  } catch (error) {
    if (isSupervisorGone(error)) {
      return 'gone';
    }

    throw error;
  }
}

// The supervisor of an older version answers a ping without the field.
function isStopping(answer: unknown): boolean {
  return isRecord(answer) && answer['stopping'] === true;
}

export function isSupervisorGone(error: unknown): boolean {
  return error instanceof WringerError && error.code === 'not-running';
}
