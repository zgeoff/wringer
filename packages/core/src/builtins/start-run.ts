import { ignoreRejection } from '@zgeoff/std';
import { z } from 'zod';
import { buildOutdatedRunRefusal } from '../dispatch/pick-command-plan.ts';
import { writeLateFailure } from '../dispatch/write-late-failure.ts';
import { findOwnValue } from '../find-own-value.ts';
import { collectEnvSecrets } from '../secrets/collect-env-secrets.ts';
import type { Secret } from '../secrets/create-secret-set.ts';
import { pickScopeRefusal } from '../secrets/pick-scope-refusal.ts';
import { readDeclaredSecrets } from '../secrets/read-declared-secrets.ts';
import type { RunView } from '../state/build-run-view.ts';
import { buildRunPaths } from '../state/build-state-paths.ts';
import { describeSupervisorExit } from '../supervisor/describe-supervisor-exit.ts';
import { formatSupervisorExit } from '../supervisor/format-supervisor-exit.ts';
import { supervisorServiceName } from '../supervisor/supervisor-request.ts';
import { toWringerError } from '../to-wringer-error.ts';
import type { BuiltinContext, SupervisorExit } from '../types.ts';
import { WringerError } from '../wringer-error.ts';
import { callRunSupervisor, isSupervisorGone } from './call-run-supervisor.ts';
import type { SupervisorReach } from './call-run-supervisor.ts';
import { pickReadyTimeoutMs } from './pick-ready-timeout-ms.ts';
import { pickStartAction } from './pick-start-action.ts';
import type { StartFacts } from './pick-start-action.ts';
import { readDeployedCommit } from './read-deployed-commit.ts';
import { readLaunchTree } from './read-launch-tree.ts';
import { writeRunCrash } from './write-run-crash.ts';

export const runDataSchema = z.strictObject({
  run: z.string(),
  target: z.string(),
  status: z.enum(['starting', 'running', 'crashed', 'ended']),
  endpoints: z.record(z.string(), z.string()),
  services: z.array(z.string()),
  reused: z.boolean(),
});

export type RunData = z.infer<typeof runDataSchema>;

export interface StartRunRequest {
  readonly command: 'up' | 'attach';
  readonly restart: boolean;
}

// `up` and `attach` hold the target's lock across check-and-create, so two at once never start two
// supervisors. A live run is reused, keeping its doctor pass, unless the caller asks for a restart.
export function startRun(ctx: BuiltinContext, request: StartRunRequest): Promise<RunData> {
  const refusal = pickScopeRefusal(ctx.wringer.features, ctx.secrets);

  if (refusal !== null) {
    return Promise.reject(refusal);
  }

  return ctx.state.withTargetLock(ctx.targetName, async () => {
    const pointers = await ctx.state.readPointers();

    const currentID = findOwnValue(pointers.currentRun, ctx.targetName);
    const current = currentID === undefined ? undefined : await ctx.state.readRun(currentID);

    if (current?.outdated === true) {
      throw buildOutdatedRunRefusal({
        run: current,
        targetName: ctx.targetName,
        mode: ctx.target.mode,
      });
    }

    const reused = await settleCurrentRun(ctx, current, request.restart);

    if (reused !== null) {
      ctx.bindRun(reused.runID);

      return toRunData(reused, true);
    }

    await runDriverInstalls(ctx);

    const runID = buildRunID(ctx.now());

    ctx.bindRun(runID);

    const declared = await readDeclaredValues(ctx);

    // A source value joins the set only now, so a feature name that holds one is refused here.
    const declaredRefusal = pickScopeRefusal(ctx.wringer.features, ctx.secrets);

    if (declaredRefusal !== null) {
      throw declaredRefusal;
    }

    // The app starts from the worktree as it stands now, so its tree is read before the start.
    const tree =
      ctx.target.mode === 'launch' ? await readLaunchTree(ctx, ctx.target, runID) : undefined;

    // The caller has its timeout already once the deadline passes, so no run starts after it.
    if (ctx.signal.aborted) {
      throw new WringerError('timeout', {
        message: `The command's deadline passed before run ${runID} started.`,
        hint: 'Pass a longer `--timeout-ms`, then run `up` again.',
      });
    }

    await ctx.state.appendEvent(runID, {
      type: 'run-started',
      at: ctx.now().toISOString(),
      target: ctx.targetName,
      mode: ctx.target.mode,
      ...(tree === undefined ? {} : { tree }),
    });

    // With a source, the file exists even when it holds no value, so a lost file is told apart. It
    // comes before the pointer, so a start killed here never leaves a current run without it. The
    // values come after, so no value stays behind in a run that no pointer names.
    if (ctx.session.declaredSecrets !== undefined && ctx.wringer.secrets.length > 0) {
      await ctx.state.createSecrets(runID);
    }

    await ctx.state.writePointers((latest) => ({
      ...latest,
      currentRun: { ...latest.currentRun, [ctx.targetName]: runID },
    }));

    // The replaced run's secrets file goes with it, as at `down`. What its commands wrote was
    // scrubbed as they wrote it.
    if (current !== undefined) {
      await ctx.state.removeSecrets(current.runID);
    }

    for (const secret of declared) {
      await ctx.state.appendSecret(runID, secret);
    }

    const readyTimeoutMs = pickReadyTimeoutMs({
      target: ctx.target,
      sessionTimeoutMs: ctx.session.timeoutMs,
    });

    try {
      await ctx.session.supervisor.start({ runID, target: ctx.targetName, readyTimeoutMs });
    } catch (error) {
      // A run whose supervisor never started can never finish starting, so it ends here.
      await writeRunCrash(
        ctx,
        runID,
        `the supervisor could not start: ${toWringerError(error).message}`,
      );

      throw error;
    }

    try {
      // A caller's deadline runs on elapsed time, so the session clock never cuts its wait short.
      const clockWaitMs = ctx.session.timeoutMs === undefined ? readyTimeoutMs : null;

      const ready = await waitForReady(ctx, runID, clockWaitMs, trackExit(ctx, runID));

      await writeDeployedRevision(ctx, ready);

      return toRunData(ready, false);
    } catch (error) {
      await stopAbandonedRun(ctx, runID, request.command);

      throw error;
    }
  });
}

// Carries out what `pickStartAction` asks for until the current run is reused or out of the way.
// Resolves the run to reuse, or null once a new run may start. A ping that times out rejects, so a
// slow supervisor is never taken for a dead one.
async function settleCurrentRun(
  ctx: BuiltinContext,
  current: RunView | undefined,
  restart: boolean,
): Promise<RunView | null> {
  let facts: StartFacts = { status: current?.status ?? null, restart, ping: null, stop: null };

  for (;;) {
    const action = pickStartAction(facts);

    if (current === undefined || action === 'start') {
      return null;
    }

    if (action === 'reuse') {
      return current;
    }

    if (action === 'mark-crashed') {
      await writeRunCrash(ctx, current.runID, "the run's supervisor stopped answering");

      return null;
    }

    facts =
      action === 'ping'
        ? {
            ...facts,
            ping: await callRunSupervisor(
              ctx.session.supervisor,
              current,
              'ping',
              makePingSignal(ctx),
            ),
          }
        : {
            ...facts,
            stop:
              action === 'wait-for-stop'
                ? await waitForStop(ctx, current)
                : await callRunSupervisor(ctx.session.supervisor, current, 'stop', ctx.signal),
          };
  }
}

const pingTimeoutMs = 2000;

function makePingSignal(ctx: BuiltinContext): AbortSignal {
  return AbortSignal.any([ctx.signal, AbortSignal.timeout(pingTimeoutMs)]);
}

// Joins a stop that already began, such as after the app crashed. A cleanup that failed belongs to
// that run, whose log tells of it, so it doesn't fail this start once the log is closed.
async function waitForStop(ctx: BuiltinContext, current: RunView): Promise<SupervisorReach> {
  try {
    return await callRunSupervisor(ctx.session.supervisor, current, 'stop', ctx.signal);
  } catch (error) {
    const view = await ctx.state.readRun(current.runID);

    if (view?.status === 'crashed' || view?.status === 'ended') {
      return 'answered';
    }

    throw error;
  }
}

function toRunData(view: RunView, reused: boolean): RunData {
  return {
    run: view.runID,
    target: view.target,
    status: view.status,
    endpoints: view.endpoints,
    services: [...view.services],
    reused,
  };
}

// Each install runs before the run exists, so one that fails leaves no run behind, and its error
// is the command's own.
async function runDriverInstalls(ctx: BuiltinContext): Promise<void> {
  const configured = ctx.target.drivers ?? {};

  for (const driver of ctx.wringer.drivers) {
    if (driver.install !== undefined && Object.hasOwn(configured, driver.name)) {
      await driver.install({ signal: ctx.signal, emit: ctx.emit });
    }
  }
}

function buildRunID(date: Date): string {
  const random = Math.floor(Math.random() * 36 ** 4)
    .toString(36)
    .padStart(4, '0');

  return `${date.getTime().toString(36)}-${random}`;
}

// The declared secrets' values, read from the session's source once and added to the command's
// secret set. The values are kept for the run's secrets file, which every later command reads.
async function readDeclaredValues(ctx: BuiltinContext): Promise<readonly Secret[]> {
  const source = ctx.session.declaredSecrets;

  if (source === undefined || ctx.wringer.secrets.length === 0) {
    return [];
  }

  const values = await readDeclaredSecrets(source, ctx.signal);

  const declared = collectEnvSecrets({ declared: ctx.wringer.secrets, env: values }).filter(
    (secret) => secret.origin === 'declared',
  );

  for (const secret of declared) {
    ctx.secrets.add(secret);
  }

  return declared;
}

const readyPollMs = 50;

interface ExitTracker {
  readonly read: () => SupervisorExit | null;
}

async function waitForReady(
  ctx: BuiltinContext,
  runID: string,
  timeoutMs: number | null,
  tracker: ExitTracker,
): Promise<RunView> {
  const deadline = timeoutMs === null ? Infinity : ctx.now().getTime() + timeoutMs;

  while (ctx.now().getTime() < deadline) {
    if (ctx.signal.aborted) {
      throw new WringerError('timeout', {
        message: `The command's deadline passed while run ${runID} started.`,
        hint: 'Pass a longer `--timeout-ms`, then run `up` again.',
      });
    }

    // The exit is read before the log, so a supervisor that wrote its last event and then exited
    // is never taken for one that exited silently.
    const exit = tracker.read();

    const view = await ctx.state.readRun(runID);

    if (view?.status === 'running') {
      return view;
    }

    if (view?.status === 'crashed' || view?.status === 'ended') {
      throw new WringerError('environment', {
        message: `Run ${runID} stopped while it started: ${view.crashReason ?? 'it ended'}.`,
        hint: `Read .wringer/runs/${runID}/children/app.log and supervisor.log.`,
      });
    }

    if (exit !== null) {
      const reason = `the supervisor exited with ${describeSupervisorExit(exit)} before the run was ready`;

      await writeRunCrash(ctx, runID, reason);

      const logText = await readLogTail(buildRunPaths(ctx.stateDir, runID).supervisorLog);

      throw new WringerError('environment', {
        message: `Run ${runID} stopped while it started: ${formatSupervisorExit(exit, logText)}`,
        hint: `Read .wringer/runs/${runID}/supervisor.log.`,
      });
    }

    await ctx.wait(readyPollMs);
  }

  throw new WringerError('timeout', {
    message: `Run ${runID} was not ready within ${String(timeoutMs)} ms.`,
    hint: `Read .wringer/runs/${runID}/children/app.log. For a slow start, raise the target's \`readyTimeoutMs\` or pass a longer \`--timeout-ms\`, then run \`up\` again.`,
  });
}

const logTailBytes = 16_384;

// The end of a log, empty when the file is missing or unreadable. A tail that starts inside a line
// loses that line, as its start may cut a URL's scheme off from the credentials after it. A tail
// that holds no line break is one cut line, so it reads as empty.
async function readLogTail(path: string): Promise<string> {
  try {
    const file = Bun.file(path);
    const start = Math.max(0, file.size - logTailBytes);

    const text = await file.slice(start).text();

    if (start === 0) {
      return text;
    }

    const lineBreak = text.indexOf('\n');

    return lineBreak === -1 ? '' : text.slice(lineBreak + 1);
  } catch {
    return '';
  }
}

// Remembers how the run's supervisor process exited, once it has, for the readiness loop to read
// between polls. A port without exit news never reports one.
function trackExit(ctx: BuiltinContext, runID: string): ExitTracker {
  let exit: SupervisorExit | null = null;

  const watch = async (): Promise<void> => {
    const found = await ctx.session.supervisor.watchExit?.(runID);

    exit = found ?? null;
  };

  ignoreRejection(watch(), "a failed watch leaves the readiness loop on the run's log alone");

  return { read: () => exit };
}

// An attach target's `revision` reads through the run's driver clients, so the deployed commit is
// stored once the run is ready. A read that fails leaves the run without one, and warns.
async function writeDeployedRevision(ctx: BuiltinContext, run: RunView): Promise<void> {
  if (ctx.target.mode !== 'attach' || ctx.target.revision === undefined) {
    return;
  }

  const deployed = await readDeployedCommit(ctx, ctx.target, run);

  if (!deployed.ok) {
    ctx.warn({ code: 'revision-differs', message: deployed.message, hint: deployed.hint });

    return;
  }

  await ctx.state.appendEvent(run.runID, {
    type: 'revision-read',
    at: ctx.now().toISOString(),
    revision: deployed.commit,
  });

  await ctx.state.writeManifest(run.runID);
}

// A run that missed its deadline must not keep its app and services up behind the error. The stop
// waits for a socket the supervisor may not have opened yet, and as the command's own error answers
// first, a failed stop can only go to the run's log.
async function stopAbandonedRun(
  ctx: BuiltinContext,
  runID: string,
  command: StartRunRequest['command'],
): Promise<void> {
  const socket = await readSupervisorSocket(ctx, runID);

  if (socket === null) {
    return;
  }

  await writeLateFailure(callSupervisorStop(ctx, socket), {
    state: ctx.state,
    runID,
    command,
    answered: null,
    now: ctx.now,
  });
}

const socketWaitMs = 10_000;

// Resolves null once the run has ended, or when its supervisor never opens a socket.
async function readSupervisorSocket(ctx: BuiltinContext, runID: string): Promise<string | null> {
  const deadline = ctx.now().getTime() + socketWaitMs;

  while (ctx.now().getTime() < deadline) {
    const view = await ctx.state.readRun(runID);

    if (view === undefined || view.status === 'crashed' || view.status === 'ended') {
      return null;
    }

    if (view.supervisor !== null) {
      return view.supervisor.socket;
    }

    await ctx.wait(readyPollMs);
  }

  return null;
}

const stopTimeoutMs = 15_000;

// A supervisor that is already gone is the state the stop wants.
async function callSupervisorStop(ctx: BuiltinContext, socket: string): Promise<void> {
  try {
    await ctx.session.supervisor.call({
      socket,
      request: { service: supervisorServiceName, method: 'stop', args: null },
      signal: AbortSignal.timeout(stopTimeoutMs),
    });
  } catch (error) {
    if (!isSupervisorGone(error)) {
      throw error;
    }
  }
}
