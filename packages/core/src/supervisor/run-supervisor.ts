import { dirname } from 'node:path';
import { match } from 'ts-pattern';
import { createActor, waitFor } from 'xstate';
import { buildRunHandle } from '../dispatch/build-run-handle.ts';
import { defaultRefusalHint } from '../host/make-fence.ts';
import type { LaunchHost } from '../launch/read-launch-host.ts';
import { appStopGraceMs, startLaunch } from '../launch/start-launch.ts';
import type { Launch } from '../launch/start-launch.ts';
import { startServices } from '../launch/start-services.ts';
import { raceDeadline } from '../race-deadline.ts';
import { getTarget } from '../registry/get-target.ts';
import { addEnvSecrets } from '../secrets/add-env-secrets.ts';
import { collectEnvSecrets } from '../secrets/collect-env-secrets.ts';
import { createScrubbingState } from '../secrets/create-scrubbing-state.ts';
import { createSecretSet, minimumTokenLength } from '../secrets/create-secret-set.ts';
import type { SecretSet } from '../secrets/create-secret-set.ts';
import { pickEndpointRefusal } from '../secrets/pick-endpoint-refusal.ts';
import { readRequiredRunSecrets, readRunSecrets } from '../secrets/read-run-secrets.ts';
import { scrubFailure } from '../secrets/scrub-envelope.ts';
import type { StatePort } from '../state/create-file-state.ts';
import type { Endpoints, RunEvent } from '../state/run-event.ts';
import { toWringerError } from '../to-wringer-error.ts';
import type { LaunchPlan, ServiceInstance, TargetDefinition, Wringer } from '../types.ts';
import type { WringerError } from '../wringer-error.ts';
import { buildShutDownSteps } from './build-shut-down-steps.ts';
import { pickPendingCleanups } from './pick-pending-cleanups.ts';
import { pickSupervisorOperation } from './pick-supervisor-operation.ts';
import { supervisorMachine } from './supervisor-machine.ts';
import type { ShutDownPlan } from './supervisor-machine.ts';
import type { SupervisorRequest } from './supervisor-request.ts';

export interface SupervisorOptions {
  readonly wringer: Wringer;
  readonly launchHost: LaunchHost;
  readonly state: StatePort;
  readonly runID: string;
  readonly target: string;
  readonly readyTimeoutMs: number;

  // The longest a stop waits for a startup step, or for one cleanup, that ignores the abort.
  readonly stopWaitMs: number;

  // The longest the app's stop waits for its last output to reach its log, when not the default.
  readonly logDrainMs?: number | undefined;
  readonly now: () => Date;
  readonly reportError: (message: string) => void;
  readonly signal?: AbortSignal | undefined;

  // True when the `up` command read the declared secrets from a source. The supervisor then reads
  // their values from the run's secrets file, not from its own env.
  readonly readsDeclaredFromRun?: boolean | undefined;
}

type Cleanup = readonly [string, () => Promise<void>];

// The supervisor owns a run's app and every driver service. It resolves once the run has stopped,
// by `stop` over the socket or by a crash of the app. Its lifecycle is the supervisor machine; the
// functions here are the I/O the machine runs.
export async function runSupervisor(options: SupervisorOptions): Promise<void> {
  const target = getTarget(options.wringer, options.target);
  const run = buildRunHandle(options.state.paths.root, options.runID);

  const socket = await options.launchHost.createSocketFolder(run.paths.socket);

  const services = new Map<string, ServiceInstance>();
  const lifetime = new AbortController();
  const serviceCommands = new AbortController();
  const startupCommands = new AbortController();

  // The supervisor's own set: the registry and env sources, the launch env, and the run's secrets
  // file, which it reloads before each append so it also scrubs what a command collected.
  const secrets = createSecretSet();

  addEnvSecrets(secrets, {
    declared: options.readsDeclaredFromRun === true ? [] : options.wringer.secrets,
    env: options.launchHost.env,
  });

  if (options.readsDeclaredFromRun === true && options.wringer.secrets.length > 0) {
    await readRequiredRunSecrets(options.state, secrets, {
      runID: options.runID,
      target: options.target,
      mode: target.mode,
    });
  }

  for (const secret of options.wringer.hooks.upload?.readSecrets?.() ?? []) {
    secrets.add(secret);
  }

  const scrubbingState = createScrubbingState(options.state, secrets, {
    beforeAppend: (runID) => readRunSecrets(options.state, secrets, runID),
  });

  const append = (event: RunEvent): Promise<void> =>
    scrubbingState.appendEvent(options.runID, event);

  const at = (): string => options.now().toISOString();
  let launch: Launch | undefined;

  const stopping = new Set<string>();

  // Each part a failed startup tried to stop and could not. The startup's error never reaches the
  // stop that cancelled it, so the stop takes these from here.
  const startupLeftovers: string[] = [];

  // Settles once the app's stop has, past its cleanup wait too, so no service, such as a stream
  // recorder, stops while the app can still log.
  let appStopped: Promise<unknown> = Promise.resolve();

  // Names each part whose stop failed. A part is marked before its stop starts, so two calls never
  // stop the same part.
  const stopStarted = async (): Promise<readonly string[]> => {
    const current = launch;

    const pending = pickPendingCleanups({
      launched: current !== undefined,
      serviceKeys: [...services.keys()],
      stopping,
    });

    for (const key of [...pending.app, ...pending.services]) {
      stopping.add(key);
    }

    const appCleanups = pending.app.flatMap((key): Cleanup[] =>
      current === undefined
        ? []
        : [
            [
              key,
              () => {
                const stoppingApp = current.stop();

                appStopped = Promise.allSettled([stoppingApp]);

                return stoppingApp;
              },
            ],
          ],
    );

    const serviceCleanups = pending.services.flatMap((key): Cleanup[] => {
      const service = services.get(key);

      return service === undefined ? [] : [[key, () => service.stop()]];
    });

    const appFailures = await runCleanups(appCleanups, options.stopWaitMs);

    // The app's own stop ends within its limit, so this wait has a bound.
    await appStopped;

    const serviceFailures = await runCleanups(serviceCleanups, options.stopWaitMs);

    return [...startupLeftovers.splice(0), ...appFailures, ...serviceFailures];
  };

  // Every cleanup runs, even after one fails, and the supervisor ends even when the final log write
  // fails. A failed cleanup or log write goes to the stop's caller, as a part may still be up.
  const shutDown = async (plan: ShutDownPlan): Promise<WringerError | null> => {
    // The commands of a startup the stop gave up on end before the cleanups, so that startup settles
    // early. A service that came up has left this signal, so its stop can still run a command.
    if (plan.gaveUpOnStartup) {
      startupCommands.abort();
    }

    const failures = await stopStarted();

    const steps = buildShutDownSteps({ ...plan, failures, at: at() });

    if (steps.abortCommands) {
      serviceCommands.abort();
    }

    try {
      for (const event of steps.events) {
        await append(event);
      }

      await options.state.writeManifest(options.runID);
    } catch (error) {
      const failure = toWringerError(error);

      // A stop that a crash or a signal began has no caller to take the failure.
      options.reportError(`The run's final log write failed: ${failure.message}`);

      return failure;
    }

    // The caller may have lost the run's secrets file, and with it the means to scrub this itself.
    return scrubFailure(steps.failure, secrets);
  };

  // The run's log is already closed, so a late part's failure goes to the supervisor's own log.
  const cleanUpLate = async (): Promise<void> => {
    for (const failure of await stopStarted()) {
      options.reportError(`A late cleanup failed for ${failure}`);
    }

    serviceCommands.abort();
  };

  // A failed first write stops the run like any startup failure, so the socket still closes.
  const startUp = async (): Promise<void> => {
    await append({ type: 'supervisor-ready', at: at(), pid: process.pid, socket });

    const plan =
      target.mode === 'launch' ? target.launch({ runDirectory: run.paths.directory }) : null;

    // The launch env goes into the set and the secrets file before the app starts, so no later
    // line of the run's log can hold a value of it.
    await keepLaunchSecrets(options, secrets, plan);

    launch = await startTarget(target, {
      plan,
      launchHost: options.launchHost,
      runDirectory: run.paths.directory,
      appLog: run.childLog('app').path,
      targetName: options.target,
      readyTimeoutMs: options.readyTimeoutMs,
      logDrainMs: options.logDrainMs,
      signal: lifetime.signal,
      onCrash: (reason) => {
        lifecycle.send({ type: 'stop', reason });
      },
      onStopFailed: (reason) => {
        startupLeftovers.push(`app: ${reason}`);
      },
    });

    lifetime.signal.throwIfAborted();

    const refusal = pickEndpointRefusal(launch.endpoints, secrets);

    if (refusal !== null) {
      throw refusal;
    }

    await append({ type: 'launch-ready', at: at(), endpoints: launch.endpoints });

    await startServices({
      wringer: options.wringer,
      targetName: options.target,
      target,
      endpoints: launch.endpoints,
      run,
      hint: target.refusalHint ?? defaultRefusalHint,
      signal: lifetime.signal,
      commandSignal: serviceCommands.signal,
      startupCommandSignal: startupCommands.signal,
      started: services,
      onReady: (key) => append({ type: 'service-ready', at: at(), service: key }),
    });

    lifetime.signal.throwIfAborted();

    await append({ type: 'run-ready', at: at() });

    await options.state.writeManifest(options.runID);
  };

  const lifecycle = createActor(supervisorMachine, {
    input: {
      stopWaitMs: options.stopWaitMs,
      startUp,
      abortStartup: () => {
        lifetime.abort();
      },
      shutDown,
      cleanUpLate,
    },
  });

  const waitForClosed = () =>
    waitFor(lifecycle, (snapshot) => snapshot.hasTag('closed'), { timeout: Infinity });

  // A second stop, such as a `down` while a crash is still stopping the run, waits for the first.
  const stop = async (): Promise<WringerError | null> => {
    lifecycle.send({ type: 'stop', reason: null });

    const closed = await waitForClosed();

    return closed.context.failure;
  };

  const answerRequest = (request: SupervisorRequest, signal: AbortSignal): Promise<unknown> =>
    match(pickSupervisorOperation(request, services, options.now().getTime()))
      .with({ kind: 'stop' }, async () => {
        const failure = await stop();

        if (failure !== null) {
          throw failure;
        }

        return { pid: process.pid };
      })
      .with({ kind: 'status' }, () => {
        const snapshot = lifecycle.getSnapshot();

        return Promise.resolve({
          pid: process.pid,
          stopping: !snapshot.matches('starting') && !snapshot.matches('running'),
        });
      })
      .with({ kind: 'call' }, (operation) => {
        const timeouts = operation.cancelAfterMs.map((delayMs) => AbortSignal.timeout(delayMs));

        return operation.call(AbortSignal.any([signal, ...timeouts]));
      })
      .with({ kind: 'refuse' }, (operation) => Promise.reject(operation.error))
      .exhaustive();

  const server = await options.launchHost.listenSupervisorSocket({
    path: socket,
    answerRequest,
    onTransportError: (error) => {
      options.reportError(`The supervisor socket failed: ${toWringerError(error).message}`);
    },
    onUnfinished: (labels) => {
      options.reportError(
        `The supervisor closed its socket before this work ended: ${labels.join(', ')}`,
      );
    },
  });

  // The startup writes the socket into the run's log, so it starts once the socket listens.
  lifecycle.start();

  const onSignal = (): void => {
    lifecycle.send({ type: 'stop', reason: 'the supervisor was signalled to stop' });
  };

  options.signal?.addEventListener('abort', onSignal, { once: true });

  // A signal that came while the socket opened fired before the listener, which never sees it.
  if (options.signal?.aborted === true) {
    onSignal();
  }

  await waitForClosed();

  await server.close(options.stopWaitMs);
  await options.launchHost.removeDirectory(dirname(socket));
}

// Each cleanup runs, even after one fails, and each failure names its part.
async function runCleanups(cleanups: readonly Cleanup[], stopWaitMs: number): Promise<string[]> {
  const settled = await Promise.allSettled(
    cleanups.map(([, cleanup]) =>
      raceDeadline(Promise.try(cleanup), AbortSignal.timeout(stopWaitMs)),
    ),
  );

  return settled.flatMap((result, index) =>
    result.status === 'rejected'
      ? [`${cleanups[index]?.[0] ?? 'unknown'}: ${toWringerError(result.reason).message}`]
      : [],
  );
}

// The launch env values under a secret-looking key are collected, and the run's other processes
// read them from the secrets file.
async function keepLaunchSecrets(
  options: SupervisorOptions,
  secrets: SecretSet,
  plan: LaunchPlan | null,
): Promise<void> {
  for (const secret of collectEnvSecrets({ declared: [], env: plan?.env ?? {} })) {
    secrets.add(secret);

    if (secret.value.length >= minimumTokenLength) {
      await options.state.appendSecret(options.runID, { name: secret.name, value: secret.value });
    }
  }
}

interface TargetStart {
  readonly plan: LaunchPlan | null;
  readonly launchHost: LaunchHost;
  readonly runDirectory: string;
  readonly appLog: string;
  readonly targetName: string;
  readonly readyTimeoutMs: number;
  readonly logDrainMs: number | undefined;
  readonly signal: AbortSignal;
  readonly onCrash: (reason: string) => void;
  readonly onStopFailed: (reason: string) => void;
}

async function startTarget(target: TargetDefinition, start: TargetStart): Promise<Launch> {
  if (start.plan !== null) {
    return startLaunch({
      host: start.launchHost,
      plan: start.plan,
      logPath: start.appLog,
      readyTimeoutMs: start.readyTimeoutMs,
      signal: start.signal,
      onCrash: start.onCrash,
      onStopFailed: start.onStopFailed,
      stopGraceMs: appStopGraceMs,
      logDrainMs: start.logDrainMs,
    });
  }

  // The run owns no app of an attach target, so its stop is a no-op, and the services stop at once.
  if (target.endpoints === undefined) {
    return { endpoints: {}, stop: () => Promise.resolve() };
  }

  const endpoints: Endpoints = await target.endpoints({ target: start.targetName });

  return { endpoints, stop: () => Promise.resolve() };
}
