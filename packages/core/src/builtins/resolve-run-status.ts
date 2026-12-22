import type { RunStatus } from '../state/append-run-event.ts';
import type { RunView } from '../state/build-run-view.ts';
import type { BuiltinContext } from '../types.ts';
import { callRunSupervisor } from './call-run-supervisor.ts';
import { isRunCrashed } from './is-run-crashed.ts';
import { writeRunCrash } from './write-run-crash.ts';

const pingTimeoutMs = 2000;

// The run's status, with a run whose log says `running` checked against its supervisor. When
// nothing listens on the run's socket, the log and the manifest record the run as crashed. A ping
// that fails in any other way, such as a timeout, leaves the status as the log has it.
export async function resolveRunStatus(ctx: BuiltinContext, run: RunView): Promise<RunStatus> {
  if (run.status !== 'running') {
    return run.status;
  }

  const signal = AbortSignal.any([ctx.signal, AbortSignal.timeout(pingTimeoutMs)]);

  const reach = await callRunSupervisor(ctx.session.supervisor, run, 'ping', signal).catch(
    () => 'unknown' as const,
  );

  if (!isRunCrashed(run.status, reach)) {
    return run.status;
  }

  await writeRunCrash(ctx, run.runID, "the run's supervisor stopped answering");

  // The log drops the crash when the run ended during the ping, so its status is read back.
  const view = await ctx.state.readRun(run.runID);

  return view?.status ?? 'crashed';
}
