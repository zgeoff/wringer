import { expect, onTestFinished, spyOn, test } from 'bun:test';
import { once } from 'node:events';
import { mkdir, readFile, readdir, rm, stat } from 'node:fs/promises';
import { createConnection } from 'node:net';
import { dirname, join } from 'node:path';
import { waitFor } from '@zgeoff/testing';
import { createTempDir } from '@zgeoff/testing/fs';
import invariant from 'tiny-invariant';
import { z } from 'zod';
import { local } from '../host/local.ts';
import { readLaunchHost } from '../launch/read-launch-host.ts';
import { createWringer } from '../registry/create-wringer.ts';
import { defineDriver } from '../registry/define-driver.ts';
import { buildRunPaths } from '../state/build-state-paths.ts';
import { createRepoState } from '../state/create-repo-state.ts';
import { buildStandInServices } from '../test-utils/build-stand-in-services.ts';
import { createSetsid } from '../test-utils/create-setsid.ts';
import { seedRun } from '../test-utils/seed-run.ts';
import type { CollectedSecret } from '../types.ts';
import { WringerError } from '../wringer-error.ts';
import { callSupervisor } from './call-supervisor.ts';
import { runSupervisor } from './run-supervisor.ts';
import { supervisorServiceName } from './supervisor-request.ts';

interface SupervisorStart {
  readonly runID: string;
  readonly signal: AbortSignal;
  readonly target: string;
  readonly stopWaitMs: number;
  readonly logDrainMs?: number | undefined;
  readonly readsDeclaredFromRun: boolean;
}

async function setupTest() {
  const directory = createTempDir('run-supervisor').path;

  const setsid = await createSetsid(directory);

  const stopGate = Promise.withResolvers<undefined>();
  const startGate = Promise.withResolvers<undefined>();
  const holdGate = Promise.withResolvers<undefined>();
  const reports: string[] = [];
  const supervisors: Promise<void>[] = [];

  const teardown = new AbortController();

  // One cleanup stops every supervisor the test started, then removes the folder they write into.
  onTestFinished(async () => {
    stopGate.resolve(undefined);
    startGate.resolve(undefined);
    holdGate.resolve(undefined);
    teardown.abort();

    await Promise.allSettled(supervisors);

    await rm(directory, { recursive: true, force: true });
  });

  const services = buildStandInServices({
    stop: stopGate.promise,
    start: startGate.promise,
    hold: holdGate.promise,
    readLog: (path) => readFile(path, 'utf8'),
  });

  const leaky = defineDriver({
    name: 'leaky',
    options: z.strictObject({}),
    targetConfig: z.strictObject({}),
    services: { store: services.store },
    client: () => ({}),
  });

  const tardy = defineDriver({
    name: 'tardy',
    options: z.strictObject({}),
    targetConfig: z.strictObject({}),
    services: { queue: services.queue },
    client: () => ({}),
  });

  const tidy = defineDriver({
    name: 'tidy',
    options: z.strictObject({}),
    targetConfig: z.strictObject({}),
    services: { shelf: services.shelf },
    client: () => ({}),
  });

  const lagging = defineDriver({
    name: 'lagging',
    options: z.strictObject({}),
    targetConfig: z.strictObject({}),
    services: { queue: services.queue },
    client: () => ({}),
  });

  const brittle = defineDriver({
    name: 'brittle',
    options: z.strictObject({}),
    targetConfig: z.strictObject({}),
    services: { till: services.till },
    client: () => ({}),
  });

  const scribe = defineDriver({
    name: 'scribe',
    options: z.strictObject({}),
    targetConfig: z.strictObject({}),
    services: { ledger: services.ledger },
    client: () => ({}),
  });

  const stuck = defineDriver({
    name: 'stuck',
    options: z.strictObject({}),
    targetConfig: z.strictObject({}),
    services: { counter: services.counter },
    client: () => ({}),
  });

  const busy = defineDriver({
    name: 'busy',
    options: z.strictObject({}),
    targetConfig: z.strictObject({}),
    services: { press: services.press },
    client: () => ({}),
  });

  const cacheMain = defineDriver({
    name: 'cache/main',
    options: z.strictObject({}),
    targetConfig: z.strictObject({}),
    services: { store: services.shelf },
    client: () => ({}),
  });

  const cache = defineDriver({
    name: 'cache',
    options: z.strictObject({}),
    targetConfig: z.strictObject({}),
    services: { 'main/store': services.shelf },
    client: () => ({}),
  });

  const fragile = defineDriver({
    name: 'fragile',
    options: z.strictObject({}),
    targetConfig: z.strictObject({}),
    services: {
      login: {
        start: () =>
          Promise.reject(
            new Error(
              'login rejected for planted-launch-token via planted-kept-value as driver-config-token on driver-url-pass',
            ),
          ),
      },
    },
    client: () => ({}),
  });

  const wringer = createWringer({ name: 'shop' })
    .secret('SHOP_API_TOKEN')
    .use(fragile({}))
    .use(cacheMain({}))
    .use(cache({}))
    .use(leaky({}))
    .use(stuck({}))
    .use(tardy({}))
    .use(tidy({}))
    .use(lagging({}))
    .use(brittle({}))
    .use(scribe({}))
    .use(busy({}))
    .target('secret-box', {
      mode: 'launch',
      access: 'read-write',
      host: local(),
      launch: () => ({
        command: ['sh', '-c', `echo '{"port":4301}'; exec sleep 60`],
        env: { SHOP_SESSION_TOKEN: 'planted-launch-token', SHOP_REGION: 'north-east' },
        ready: (line) => (line['port'] === 4301 ? { web: 'http://127.0.0.1:4301' } : null),
      }),
      drivers: { fragile: () => ({}) },
    })
    .target('credentials-box', {
      mode: 'attach',
      access: 'read-write',
      host: local(),
      endpoints: () => ({ web: 'http://shopper:hunter2pass@127.0.0.1:4302' }),
      drivers: { tidy: () => ({}) },
    })
    .target('token-box', {
      mode: 'attach',
      access: 'read-write',
      host: local(),
      endpoints: () => ({ web: 'http://127.0.0.1:4303/?key=planted-shop-token' }),
      drivers: { tidy: () => ({}) },
    })
    .target('busy-box', {
      mode: 'attach',
      access: 'read-write',
      host: local(),
      drivers: { busy: () => ({}) },
    })
    .target('box', {
      mode: 'attach',
      access: 'read-write',
      host: local(),
      drivers: { leaky: () => ({}) },
    })
    .target('stuck-box', {
      mode: 'attach',
      access: 'read-write',
      host: local(),
      drivers: { stuck: () => ({}) },
    })
    .target('late', {
      mode: 'attach',
      access: 'read-write',
      host: local(),
      drivers: { tardy: () => ({}) },
    })
    .target('tidy-box', {
      mode: 'attach',
      access: 'read-write',
      host: local(),
      drivers: { tidy: () => ({}) },
    })
    .target('brittle-box', {
      mode: 'attach',
      access: 'read-write',
      host: local(),
      drivers: { brittle: () => ({}), tidy: () => ({}) },
    })
    .target('scribe-box', {
      mode: 'launch',
      access: 'read-write',
      host: local(),
      launch: () => ({
        command: [
          'sh',
          '-c',
          `trap 'echo closing; exit 0' TERM; echo '{"port":4300}'; while :; do sleep 0.05; done`,
        ],
        ready: (line) => (line['port'] === 4300 ? { web: 'http://127.0.0.1:4300' } : null),
      }),
      drivers: { scribe: () => ({}) },
    })
    .target('slow-scribe-box', {
      mode: 'launch',
      access: 'read-write',
      host: local(),
      launch: () => ({
        command: [
          'sh',
          '-c',
          `trap 'sleep 0.6; echo closing late; exit 0' TERM; echo '{"port":4300}'; while :; do sleep 0.05; done`,
        ],
        ready: (line) => (line['port'] === 4300 ? { web: 'http://127.0.0.1:4300' } : null),
      }),
      drivers: { scribe: () => ({}) },
    })
    .target('mixed-box', {
      mode: 'attach',
      access: 'read-write',
      host: local(),
      drivers: { tidy: () => ({}), lagging: () => ({}) },
    })
    .target('clash-box', {
      mode: 'attach',
      access: 'read-write',
      host: local(),
      drivers: { 'cache/main': () => ({}), cache: () => ({}) },
    })
    .target('held-box', {
      mode: 'launch',
      access: 'read-write',
      host: local(),

      // The holder marks itself once it has its own session, so a stop never catches it in the
      // app's group.
      launch: (launch) => ({
        command: [
          'sh',
          '-c',
          `"$1" sh -c ': > "$1"; exec sleep 3' holder "$0" & while [ ! -e "$0" ]; do sleep 0.01; done; while :; do sleep 0.05; done`,
          join(launch.runDirectory, 'holder-ready'),
          setsid,
        ],
        ready: () => null,
      }),
      drivers: {},
    })
    .build();

  const state = createRepoState(directory, wringer.stateDir);
  const appendEvent = spyOn(state, 'appendEvent');

  const launchHost = {
    ...readLaunchHost(),
    env: { ...process.env, SHOP_API_TOKEN: 'planted-shop-token' },
  };

  const removeDirectory = spyOn(launchHost, 'removeDirectory');
  const listenSocket = spyOn(launchHost, 'listenSupervisorSocket');

  const startSupervisor = (input: SupervisorStart) => {
    const supervising = runSupervisor({
      wringer,
      launchHost,
      state,
      runID: input.runID,
      target: input.target,
      readyTimeoutMs: 5000,
      stopWaitMs: input.stopWaitMs,
      logDrainMs: input.logDrainMs,
      now: () => new Date(),
      reportError: (message) => {
        reports.push(message);
      },
      signal: AbortSignal.any([input.signal, teardown.signal]),
      readsDeclaredFromRun: input.readsDeclaredFromRun,
    });

    supervisors.push(supervising);

    return supervising;
  };

  return {
    stopCalls: services.calls,
    reports,

    // Reads the run as it stands the moment the stop call answers, with success or an error.
    stopThenRead: async (socket: string, runID: string) => {
      await Promise.allSettled([
        callSupervisor({
          socket,
          request: { service: supervisorServiceName, method: 'stop', args: null },
          signal: AbortSignal.timeout(5000),
        }),
      ]);

      return state.readRun(runID);
    },
    callStop: (socket: string) =>
      callSupervisor({
        socket,
        request: { service: supervisorServiceName, method: 'stop', args: null },
        signal: AbortSignal.timeout(5000),
      }),
    callHold: (socket: string) =>
      callSupervisor({
        socket,
        request: { service: 'stuck/counter', method: 'hold', args: null },
        signal: AbortSignal.timeout(5000),
      }),
    callWatch: (socket: string, deadlineAt: number) =>
      callSupervisor({
        socket,
        request: { service: 'stuck/counter', method: 'watch', args: null, deadlineAt },
        signal: AbortSignal.timeout(5000),
      }),
    openStopGate: () => {
      stopGate.resolve(undefined);
    },
    callStatus: (socket: string) =>
      callSupervisor({
        socket,
        request: { service: supervisorServiceName, method: 'status', args: null },
        signal: AbortSignal.timeout(5000),
      }),
    openStartGate: () => {
      startGate.resolve(undefined);
    },
    readRun: (runID: string) => state.readRun(runID),
    readRunEvents: (runID: string) => state.readRunEvents(runID),
    readSecrets: (runID: string) => state.readSecrets(runID),
    keepSecret: (runID: string, secret: CollectedSecret) => state.appendSecret(runID, secret),
    readLog: (runID: string) => readFile(buildRunPaths(state.paths.root, runID).log, 'utf8'),
    runFolder: (runID: string) => buildRunPaths(state.paths.root, runID).directory,
    appendEvent,
    removeDirectory,
    listenSocket,
    seed: { run: (runID: string) => seedRun(state, runID) },
    runSupervisor: (
      runID: string,
      signal: AbortSignal = teardown.signal,
      target = 'box',
      stopWaitMs = 1000,
    ) => startSupervisor({ runID, signal, target, stopWaitMs, readsDeclaredFromRun: false }),

    // The app of `held-box` leaves a process that holds its output, so its stop runs out the wait
    // for the log, which this run keeps short.
    runHeldSupervisor: (runID: string) =>
      startSupervisor({
        runID,
        signal: teardown.signal,
        target: 'held-box',
        stopWaitMs: 4000,
        logDrainMs: 100,
        readsDeclaredFromRun: false,
      }),
    runSupervisorFromRun: (runID: string) =>
      startSupervisor({
        runID,
        signal: teardown.signal,
        target: 'box',
        stopWaitMs: 1000,
        readsDeclaredFromRun: true,
      }),
  };
}

test('#runSupervisor answers a second stop only once the first has ended the run', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('shelf-run');

  const supervising = ctx.runSupervisor('shelf-run');

  const ready = await waitFor(async () => {
    const view = await ctx.readRun('shelf-run');

    invariant(view?.status === 'running', 'The run is not running yet.');

    return view;
  });

  const socket = ready.supervisor?.socket ?? '';
  const first = ctx.stopThenRead(socket, 'shelf-run');

  await waitFor(() => {
    invariant(ctx.stopCalls.length > 0, 'No stop has run yet.');
  });

  const second = ctx.stopThenRead(socket, 'shelf-run');

  ctx.openStopGate();

  const [afterFirst, afterSecond] = await Promise.all([first, second, supervising]);

  expect([afterFirst?.status, afterSecond?.status]).toStrictEqual(['crashed', 'crashed']);
});

test('#runSupervisor reports a failed final log write when a signal stopped the run', async () => {
  const ctx = await setupTest();

  const signal = new AbortController();

  await ctx.seed.run('shelf-run');

  const supervising = ctx.runSupervisor('shelf-run', signal.signal);

  await waitFor(async () => {
    const view = await ctx.readRun('shelf-run');

    invariant(view?.status === 'running', 'The run is not running yet.');

    // The log shows the run as running before the supervisor writes its manifest.
    await stat(join(ctx.runFolder('shelf-run'), 'manifest.json'));

    return view;
  });

  await rm(join(ctx.runFolder('shelf-run'), 'manifest.json'));
  await mkdir(join(ctx.runFolder('shelf-run'), 'manifest.json', 'blocked'), { recursive: true });

  ctx.openStopGate();
  signal.abort();

  await supervising;

  expect(ctx.reports).toSatisfyAny((report: string) =>
    report.startsWith("The run's final log write failed:"),
  );
});

test('#runSupervisor ends and frees its socket when its final log write fails', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('shelf-run');

  const supervising = ctx.runSupervisor('shelf-run');

  const ready = await waitFor(async () => {
    const view = await ctx.readRun('shelf-run');

    invariant(view?.status === 'running', 'The run is not running yet.');

    // The log shows the run as running before the supervisor writes its manifest.
    await stat(join(ctx.runFolder('shelf-run'), 'manifest.json'));

    return view;
  });

  await rm(join(ctx.runFolder('shelf-run'), 'manifest.json'));
  await mkdir(join(ctx.runFolder('shelf-run'), 'manifest.json', 'blocked'), { recursive: true });

  ctx.openStopGate();

  const socket = ready.supervisor?.socket ?? '';

  const [stopFailure] = await Promise.all([
    ctx.callStop(socket).catch((error: unknown) => error),
    supervising,
  ]);

  expect(stopFailure).toBeInstanceOf(WringerError);

  await expect(readdir(dirname(socket))).rejects.toMatchObject({ code: 'ENOENT' });
});

test('#runSupervisor ends and closes its socket when its first log write fails', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('shelf-run');

  await rm(join(ctx.runFolder('shelf-run'), 'log.ndjson'));
  await mkdir(join(ctx.runFolder('shelf-run'), 'log.ndjson', 'blocked'), { recursive: true });

  await ctx.runSupervisor('shelf-run');

  const [socket = ''] = ctx.appendEvent.mock.calls.flatMap(([, event]) =>
    event.type === 'supervisor-ready' ? [event.socket] : [],
  );

  await expect(readdir(dirname(socket))).rejects.toMatchObject({ code: 'ENOENT' });
  await expect(ctx.callStatus(socket)).rejects.toThrow();
});

test('#runSupervisor answers a call to a method every object inherits with a usage error', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('shelf-run');

  const supervising = ctx.runSupervisor('shelf-run');

  const ready = await waitFor(async () => {
    const view = await ctx.readRun('shelf-run');

    invariant(view?.status === 'running', 'The run is not running yet.');

    return view;
  });

  const socket = ready.supervisor?.socket ?? '';

  const called = callSupervisor({
    socket,
    request: { service: 'leaky/store', method: 'constructor', args: null },
    signal: AbortSignal.timeout(5000),
  });

  await expect(called).rejects.toMatchObject({ code: 'usage' });

  ctx.openStopGate();

  await Promise.all([ctx.stopThenRead(socket, 'shelf-run'), supervising]);
});

test('#runSupervisor ends the run as crashed and still stops the other services when a stop throws at once', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('shelf-run');

  const supervising = ctx.runSupervisor('shelf-run', undefined, 'brittle-box');

  const ready = await waitFor(async () => {
    const view = await ctx.readRun('shelf-run');

    invariant(view?.status === 'running', 'The run is not running yet.');

    return view;
  });

  await Promise.allSettled([ctx.callStop(ready.supervisor?.socket ?? ''), supervising]);

  const ended = await ctx.readRun('shelf-run');

  expect({ status: ended?.status, stopCalls: ctx.stopCalls }).toStrictEqual({
    status: 'crashed',
    stopCalls: ['shelf exited 0'],
  });
});

test('#runSupervisor scrubs the failure it answers a stop with', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('shelf-run');
  await ctx.keepSecret('shelf-run', { name: 'till.state', value: 'till jammed' });

  const supervising = ctx.runSupervisor('shelf-run', undefined, 'brittle-box');

  const ready = await waitFor(async () => {
    const view = await ctx.readRun('shelf-run');

    invariant(view?.status === 'running', 'The run is not running yet.');

    return view;
  });

  const [stop] = await Promise.allSettled([
    ctx.callStop(ready.supervisor?.socket ?? ''),
    supervising,
  ]);

  expect(stop).toStrictEqual({
    status: 'rejected',
    reason: expect.objectContaining({
      code: 'environment',
      message: expect.stringContaining('The [redacted:till.state].'),
    }),
  });
});

test('#runSupervisor stops the app before the services, so a service sees what the app logged as it stopped', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('shelf-run');

  const supervising = ctx.runSupervisor('shelf-run', undefined, 'scribe-box');

  const ready = await waitFor(async () => {
    const view = await ctx.readRun('shelf-run');

    invariant(view?.status === 'running', 'The run is not running yet.');

    return view;
  });

  await Promise.all([ctx.stopThenRead(ready.supervisor?.socket ?? '', 'shelf-run'), supervising]);

  expect(ctx.stopCalls).toContain('closing');
});

test('#runSupervisor stops the services only once the app has exited, even past the cleanup wait', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('shelf-run');

  const supervising = ctx.runSupervisor('shelf-run', undefined, 'slow-scribe-box', 200);

  const ready = await waitFor(async () => {
    const view = await ctx.readRun('shelf-run');

    invariant(view?.status === 'running', 'The run is not running yet.');

    return view;
  });

  await Promise.allSettled([ctx.callStop(ready.supervisor?.socket ?? ''), supervising]);

  expect(ctx.stopCalls).toContain('closing late');
});

test('#runSupervisor lets a service run a command from its stop', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('shelf-run');

  const supervising = ctx.runSupervisor('shelf-run', undefined, 'tidy-box');

  const ready = await waitFor(async () => {
    const view = await ctx.readRun('shelf-run');

    invariant(view?.status === 'running', 'The run is not running yet.');

    return view;
  });

  const [ended] = await Promise.all([
    ctx.stopThenRead(ready.supervisor?.socket ?? '', 'shelf-run'),
    supervising,
  ]);

  expect({ status: ended?.status, stopCalls: ctx.stopCalls }).toStrictEqual({
    status: 'ended',
    stopCalls: ['shelf exited 0'],
  });
});

test('#runSupervisor removes its socket folder through the launch host once the run ends', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('shelf-run');

  const supervising = ctx.runSupervisor('shelf-run');

  const ready = await waitFor(async () => {
    const view = await ctx.readRun('shelf-run');

    invariant(view?.status === 'running', 'The run is not running yet.');

    return view;
  });

  ctx.openStopGate();

  const socket = ready.supervisor?.socket ?? '';

  await Promise.all([ctx.stopThenRead(socket, 'shelf-run'), supervising]);

  expect(ctx.removeDirectory).toHaveBeenCalledExactlyOnceWith(dirname(socket));
});

test('#runSupervisor ends a connection that sent no request when the run stops', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('shelf-run');

  const supervising = ctx.runSupervisor('shelf-run');

  const ready = await waitFor(async () => {
    const view = await ctx.readRun('shelf-run');

    invariant(view?.status === 'running', 'The run is not running yet.');

    return view;
  });

  const socket = ready.supervisor?.socket ?? '';
  const idle = createConnection(socket);

  onTestFinished(() => {
    idle.destroy();
  });

  await once(idle, 'connect');

  ctx.openStopGate();

  await Promise.all([ctx.stopThenRead(socket, 'shelf-run'), supervising]);

  await waitFor(() => {
    invariant(idle.closed, 'The idle connection is still open.');
  });

  expect(idle.closed).toBeTrue();
});

test('#runSupervisor ends a connection whose client keeps its side open after the answer when the run stops', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('shelf-run');

  const supervising = ctx.runSupervisor('shelf-run');

  const ready = await waitFor(async () => {
    const view = await ctx.readRun('shelf-run');

    invariant(view?.status === 'running', 'The run is not running yet.');

    return view;
  });

  const socket = ready.supervisor?.socket ?? '';
  const lingering = createConnection({ path: socket, allowHalfOpen: true });
  const writeErrors: unknown[] = [];

  onTestFinished(() => {
    lingering.destroy();
  });

  lingering.on('error', (error) => {
    writeErrors.push(error);
  });

  await once(lingering, 'connect');

  lingering.write(
    `${JSON.stringify({ service: supervisorServiceName, method: 'status', args: null })}\n`,
  );

  lingering.resume();

  await once(lingering, 'end');

  ctx.openStopGate();

  await Promise.all([ctx.stopThenRead(socket, 'shelf-run'), supervising]);

  // The client learns that the supervisor closed its end only when it writes to it.
  const closed = await waitFor(() => {
    lingering.write('ping\n');

    invariant(lingering.closed, 'The lingering connection is still open.');

    return lingering.closed;
  });

  expect(closed).toBeTrue();
});

test('#runSupervisor tells a ping whether the run is stopping', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('shelf-run');

  const supervising = ctx.runSupervisor('shelf-run');

  const ready = await waitFor(async () => {
    const view = await ctx.readRun('shelf-run');

    invariant(view?.status === 'running', 'The run is not running yet.');

    return view;
  });

  const socket = ready.supervisor?.socket ?? '';

  const ping = () =>
    callSupervisor({
      socket,
      request: { service: supervisorServiceName, method: 'ping', args: null },
      signal: AbortSignal.timeout(5000),
    });

  const running = await ping();

  const stop = ctx.callStop(socket);

  // The store's stop waits for the gate, so the run is still stopping when the second ping comes.
  const stopping = await waitFor(async () => {
    const answer = await ping();

    expect(answer).toStrictEqual({ pid: process.pid, stopping: true });

    return answer;
  });

  ctx.openStopGate();

  await Promise.allSettled([stop, supervising]);

  expect({ running, stopping }).toStrictEqual({
    running: { pid: process.pid, stopping: false },
    stopping: { pid: process.pid, stopping: true },
  });
});

test('#runSupervisor ends the run and frees its socket when a service call never settles', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('shelf-run');

  const supervising = ctx.runSupervisor('shelf-run', undefined, 'stuck-box', 300);

  const ready = await waitFor(async () => {
    const view = await ctx.readRun('shelf-run');

    invariant(view?.status === 'running', 'The run is not running yet.');

    return view;
  });

  const socket = ready.supervisor?.socket ?? '';
  const holding = Promise.allSettled([ctx.callHold(socket)]);

  await waitFor(() => {
    invariant(ctx.stopCalls.includes('hold'), 'The held stop has not run yet.');
  });

  await Promise.all([ctx.callStop(socket), supervising]);

  const [held] = await holding;

  expect({
    removed: ctx.removeDirectory.mock.calls,
    held: held.status,
    reports: ctx.reports,
  }).toStrictEqual({
    removed: [[dirname(socket)]],
    held: 'rejected',
    reports: [
      'The supervisor closed its socket before this work ended: answer a supervisor connection',
    ],
  });
});

test('#runSupervisor cancels a service call a second before its deadline while the caller still waits', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('shelf-run');

  const supervising = ctx.runSupervisor('shelf-run', undefined, 'stuck-box');

  const ready = await waitFor(async () => {
    const view = await ctx.readRun('shelf-run');

    invariant(view?.status === 'running', 'The run is not running yet.');

    return view;
  });

  const deadlineAt = Date.now() + 1500;
  const socket = ready.supervisor?.socket ?? '';

  const watched = await ctx.callWatch(socket, deadlineAt);

  await Promise.all([ctx.callStop(socket), supervising]);

  expect(watched).toStrictEqual({
    cancelledAtMs: expect.toBeWithin(deadlineAt - 1000, deadlineAt - 500),
  });
});

test('#runSupervisor listens on its socket through the launch host', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('shelf-run');

  const supervising = ctx.runSupervisor('shelf-run');

  const ready = await waitFor(async () => {
    const view = await ctx.readRun('shelf-run');

    invariant(view?.status === 'running', 'The run is not running yet.');

    return view;
  });

  const socket = ready.supervisor?.socket ?? '';

  ctx.openStopGate();

  await Promise.all([ctx.stopThenRead(socket, 'shelf-run'), supervising]);

  expect(ctx.listenSocket).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ path: socket }),
  );
});

test('#runSupervisor lets only its owner reach the socket, whatever the umask', async () => {
  const ctx = await setupTest();

  const umask = process.umask(0);

  onTestFinished(() => {
    process.umask(umask);
  });

  await ctx.seed.run('shelf-run');

  const supervising = ctx.runSupervisor('shelf-run');

  const ready = await waitFor(async () => {
    const view = await ctx.readRun('shelf-run');

    invariant(view?.status === 'running', 'The run is not running yet.');

    return view;
  });

  const socket = ready.supervisor?.socket ?? '';

  const [folderInfo, socketInfo] = await Promise.all([stat(dirname(socket)), stat(socket)]);

  ctx.openStopGate();

  await Promise.all([ctx.stopThenRead(socket, 'shelf-run'), supervising]);

  expect({
    folder: folderInfo.mode & 0o777,
    socket: socketInfo.mode & 0o777,
  }).toStrictEqual({ folder: 0o700, socket: 0o600 });
});

test('#runSupervisor ends the run and frees its socket when a startup step ignores the stop', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('queue-run');

  const teardown = new AbortController();

  const supervising = ctx.runSupervisor('queue-run', teardown.signal, 'late', 300);

  const supervisor = await waitFor(async () => {
    const view = await ctx.readRun('queue-run');

    invariant(view?.supervisor, 'The run has no supervisor yet.');

    return view.supervisor;
  });

  teardown.abort();

  await supervising;

  const view = await ctx.readRun('queue-run');

  expect(view?.status).toBe('crashed');

  await expect(readdir(dirname(supervisor.socket))).rejects.toMatchObject({ code: 'ENOENT' });
});

test('#runSupervisor stops a service that came up after the stop stopped waiting for it', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('queue-run');

  const teardown = new AbortController();

  const supervising = ctx.runSupervisor('queue-run', teardown.signal, 'late', 300);

  await waitFor(async () => {
    const view = await ctx.readRun('queue-run');

    invariant(view?.supervisor, 'The run has no supervisor yet.');

    return view.supervisor;
  });

  teardown.abort();

  await supervising;

  ctx.openStartGate();

  const stopCalls = await waitFor(() => {
    invariant(ctx.stopCalls.length > 0, 'No stop has run yet.');

    return ctx.stopCalls;
  });

  expect(stopCalls).toStrictEqual(['queue']);
});

test('#runSupervisor ends a command the startup runs once the stop stops waiting for the startup', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('press-run');

  const teardown = new AbortController();

  const supervising = ctx.runSupervisor('press-run', teardown.signal, 'busy-box', 300);

  await waitFor(async () => {
    const view = await ctx.readRun('press-run');

    invariant(view?.supervisor, 'The run has no supervisor yet.');

    return view.supervisor;
  });

  teardown.abort();

  await supervising;

  const calls = await waitFor(
    () => {
      invariant(ctx.stopCalls.length > 0, 'No stop has run yet.');

      return ctx.stopCalls;
    },
    { timeoutMs: 3000 },
  );

  expect(calls).toStrictEqual(['press command rejected']);
});

test('#runSupervisor logs and answers the failed stop of an app that the stop cancelled before it got ready', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('held-run');

  const supervising = ctx.runHeldSupervisor('held-run');

  const supervisor = await waitFor(async () => {
    const view = await ctx.readRun('held-run');

    invariant(view?.supervisor, 'The run has no supervisor yet.');

    return view.supervisor;
  });

  await waitFor(async () => {
    const holding = await Bun.file(join(ctx.runFolder('held-run'), 'holder-ready')).exists();

    invariant(holding, 'The app has not started its output holder yet.');
  });

  const [answer] = await Promise.allSettled([ctx.callStop(supervisor.socket), supervising]);
  const ended = await ctx.readRun('held-run');

  expect({ answer, reason: ended?.crashReason }).toStrictEqual({
    answer: {
      status: 'rejected',
      reason: expect.objectContaining({
        code: 'environment',
        message: expect.stringContaining("app: The app's output still had not reached its log"),
      }),
    },
    reason: expect.stringContaining("cleanup failed for app: The app's output still had not"),
  });
});

test('#runSupervisor lets a service that came up run a command from its stop after the stop gave up on a later startup', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('mixed-run');

  const teardown = new AbortController();

  const supervising = ctx.runSupervisor('mixed-run', teardown.signal, 'mixed-box', 300);

  await waitFor(async () => {
    const events = await ctx.readRunEvents('mixed-run');

    invariant(
      events.some((event) => event.type === 'service-ready'),
      'No service is ready yet.',
    );
  });

  teardown.abort();

  await supervising;

  expect(ctx.stopCalls).toStrictEqual(['shelf exited 0']);
});

test('#runSupervisor starts no service and ends the run when two driver services share a key', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('clash-run');
  await ctx.runSupervisor('clash-run', undefined, 'clash-box');

  const ended = await ctx.readRun('clash-run');

  expect({ reason: ended?.crashReason, stopCalls: ctx.stopCalls }).toStrictEqual({
    reason: 'Two driver services share the key cache/main/store.',
    stopCalls: [],
  });
});

test('#runSupervisor starts nothing and ends the run when its stop signal fired already', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('shelf-run');
  await ctx.runSupervisor('shelf-run', AbortSignal.abort());

  const view = await ctx.readRun('shelf-run');

  expect({ reason: view?.crashReason, stopCalls: ctx.stopCalls }).toStrictEqual({
    reason: 'the supervisor was signalled to stop',
    stopCalls: [],
  });
});

test('#runSupervisor records a service that failed to stop in the crash reason', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('shelf-run');

  const supervising = ctx.runSupervisor('shelf-run');

  const ready = await waitFor(async () => {
    const view = await ctx.readRun('shelf-run');

    invariant(view?.status === 'running', 'The run is not running yet.');

    return view;
  });

  ctx.openStopGate();

  await Promise.allSettled([ctx.callStop(ready.supervisor?.socket ?? ''), supervising]);

  const ended = await ctx.readRun('shelf-run');

  expect(ended?.crashReason).toBe('cleanup failed for leaky/store: The store kept its lock.');
});

test('#runSupervisor answers a stop with an environment error when a service fails to stop', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('shelf-run');

  const supervising = ctx.runSupervisor('shelf-run');

  const ready = await waitFor(async () => {
    const view = await ctx.readRun('shelf-run');

    invariant(view?.status === 'running', 'The run is not running yet.');

    return view;
  });

  ctx.openStopGate();

  const [answer] = await Promise.allSettled([
    ctx.callStop(ready.supervisor?.socket ?? ''),
    supervising,
  ]);

  expect(answer).toMatchObject({ status: 'rejected', reason: { code: 'environment' } });
});

test('#runSupervisor fails with environment when it reads declared secrets from a run with no secrets file', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('bare-run');

  const [settled] = await Promise.allSettled([ctx.runSupervisorFromRun('bare-run')]);

  expect(settled).toMatchObject({ status: 'rejected', reason: { code: 'environment' } });
});

test('#runSupervisor scrubs a launch env secret from the crashed event and keeps it for later commands', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('secret-run');
  await Promise.allSettled([ctx.runSupervisor('secret-run', undefined, 'secret-box')]);

  const events = await ctx.readRunEvents('secret-run');
  const secrets = await ctx.readSecrets('secret-run');
  const log = await ctx.readLog('secret-run');

  expect({
    crashed: events.find((event) => event.type === 'crashed'),
    secrets,
    log: log.includes('planted-launch-token'),
  }).toStrictEqual({
    crashed: {
      type: 'crashed',
      at: expect.any(String),
      reason: expect.stringContaining('login rejected for [redacted:SHOP_SESSION_TOKEN]'),
    },
    secrets: [{ name: 'SHOP_SESSION_TOKEN', value: 'planted-launch-token', origin: 'collected' }],
    log: false,
  });
});

test('#runSupervisor scrubs a secret that a command kept in the secrets file before an append', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('kept-run');
  await ctx.keepSecret('kept-run', { name: 'notes.session', value: 'planted-kept-value' });
  await Promise.allSettled([ctx.runSupervisor('kept-run', undefined, 'secret-box')]);

  const events = await ctx.readRunEvents('kept-run');

  expect(events.find((event) => event.type === 'crashed')).toStrictEqual({
    type: 'crashed',
    at: expect.any(String),
    reason: expect.stringContaining('via [redacted:notes.session]'),
  });
});

test('#runSupervisor scrubs a driver config token and a URL password that a drive kept from the crashed event and the log', async () => {
  const ctx = await setupTest();

  await ctx.seed.run('config-run');
  await ctx.keepSecret('config-run', { name: 'notes.apiToken', value: 'driver-config-token' });
  await ctx.keepSecret('config-run', { name: 'notes.url', value: 'driver-url-pass' });
  await Promise.allSettled([ctx.runSupervisor('config-run', undefined, 'secret-box')]);

  const events = await ctx.readRunEvents('config-run');
  const log = await ctx.readLog('config-run');

  expect({
    crashed: events.find((event) => event.type === 'crashed'),
    leaked: /driver-config-token|driver-url-pass/u.test(`${JSON.stringify(events)}${log}`),
  }).toStrictEqual({
    crashed: {
      type: 'crashed',
      at: expect.any(String),
      reason: expect.stringContaining('as [redacted:notes.apiToken] on [redacted:notes.url]'),
    },
    leaked: false,
  });
});

test.each(['credentials-box', 'token-box'])(
  '#runSupervisor refuses an endpoint that holds credentials or a declared secret on %s',
  async (target) => {
    const ctx = await setupTest();

    await ctx.seed.run('refused-run');
    await Promise.allSettled([ctx.runSupervisor('refused-run', undefined, target)]);

    const events = await ctx.readRunEvents('refused-run');

    expect(events.map((event) => event.type)).not.toContain('launch-ready');

    expect(events.find((event) => event.type === 'crashed')).toStrictEqual({
      type: 'crashed',
      at: expect.any(String),
      reason: expect.stringMatching(
        /^The endpoint web holds (?:URL credentials|the declared secret)/u,
      ),
      hint: expect.stringMatching(/as a header/u),
    });
  },
);
