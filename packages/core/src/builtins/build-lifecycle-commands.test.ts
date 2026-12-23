import { expect, onTestFinished, test } from 'bun:test';
import { once } from 'node:events';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { waitFor } from '@zgeoff/testing';
import invariant from 'tiny-invariant';
import { z } from 'zod';
import { runGit } from '../git/run-git.ts';
import { local } from '../host/local.ts';
import { createWringer } from '../registry/create-wringer.ts';
import { defineDriver } from '../registry/define-driver.ts';
import { buildRunPaths } from '../state/build-state-paths.ts';
import { callSupervisor } from '../supervisor/call-supervisor.ts';
import { listenSupervisorSocket } from '../supervisor/listen-supervisor-socket.ts';
import { makeProcessSupervisorPort } from '../supervisor/make-process-supervisor-port.ts';
import { createShopWringer } from '../test-utils/create-shop-wringer.ts';
import { createTestSession } from '../test-utils/create-test-session.ts';
import type { SupervisorStartRequest } from '../types.ts';
import { WringerError } from '../wringer-error.ts';

async function setupTest() {
  const wringer = createShopWringer();
  const treeGate = Promise.withResolvers<undefined>();

  // Before the session, so gated work ends before the session's cleanup waits for it.
  onTestFinished(() => {
    treeGate.resolve(undefined);
  });

  const shop = await createTestSession({ wringer });

  // It closes each connection once the request arrives, as a supervisor that dies mid-call does.
  const brokenSocket = join(shop.repo.root, 'broken.sock');

  const broken = createServer((connection) => {
    connection.once('data', () => {
      connection.destroy();
    });
  });

  broken.listen(brokenSocket);

  onTestFinished(() => {
    broken.close();
  });

  await once(broken, 'listening');

  // A registry with one feature whose name a test can make hold the declared secret.
  const scoped = createWringer({ name: 'scoped' })
    .secret('SAMPLE_API_TOKEN')
    .target('local', {
      mode: 'launch',
      access: 'read-write',
      host: local(),
      launch: () => ({
        command: ['sh', '-c', `echo '{"event":"listening","port":4003}'; exec sleep 60`],
        ready: (line) => (line['event'] === 'listening' ? { web: 'http://127.0.0.1:4003' } : null),
      }),
    })
    .feature({
      name: 'verify-planted-scope-token',
      summary: 'Check a scope',
      area: 'Scopes',
    })
    .build();

  // A target that gives its app an hour to print its ready line, past the default.
  const patient = createWringer({ name: 'patient' })
    .target('slow', {
      mode: 'launch',
      access: 'read-write',
      host: local(),
      readyTimeoutMs: 3_600_000,
      launch: () => ({
        command: ['sh', '-c', `echo '{"event":"listening","port":4004}'; exec sleep 60`],
        ready: (line) => (line['event'] === 'listening' ? { web: 'http://127.0.0.1:4004' } : null),
      }),
    })
    .feature({ name: 'checkout', summary: 'Pay for the cart', area: 'Cart' })
    .build();

  // The patient registry's own session, so its supervisor starts the patient target. Only a test
  // that runs the patient target creates its repo.
  let patientSession: ReturnType<typeof createTestSession> | undefined;

  const openPatientShop = () => {
    patientSession ??= createTestSession({ wringer: patient });

    return patientSession;
  };

  const patientStarts: SupervisorStartRequest[] = [];
  const installs: string[] = [];

  // `kiln` installs and says so, `loom` installs, and `jam` fails its install.
  const kiln = defineDriver({
    name: 'kiln',
    options: z.strictObject({}),
    targetConfig: z.strictObject({}),
    client: () => ({}),
    install: (installCtx) => {
      installs.push('kiln');
      installCtx.emit('kiln-install', { build: 'glaze 4' });

      return Promise.resolve();
    },
  });

  const loom = defineDriver({
    name: 'loom',
    options: z.strictObject({}),
    targetConfig: z.strictObject({}),
    client: () => ({}),
    install: () => {
      installs.push('loom');

      return Promise.resolve();
    },
  });

  const jam = defineDriver({
    name: 'jam',
    options: z.strictObject({}),
    targetConfig: z.strictObject({}),
    client: () => ({}),
    install: () =>
      Promise.reject(
        new WringerError('environment', {
          message: 'The install of glaze 4 failed with exit code 1: no network',
          hint: 'Run `kiln-install glaze`, then run `up` again.',
        }),
      ),
  });

  const flue = defineDriver({
    name: 'flue',
    options: z.strictObject({}),
    targetConfig: z.strictObject({}),
    client: () => ({}),
    services: {
      fan: {
        start: () =>
          Promise.reject(
            new WringerError('environment', {
              message: 'The fan of the flue is not installed.',
              hint: 'Run `flue-install fan`, then run `up` again.',
            }),
          ),
      },
    },
  });

  const damper = defineDriver({
    name: 'damper',
    options: z.strictObject({}),
    targetConfig: z.strictObject({}),
    client: () => ({}),
    services: {
      plate: {
        start: () =>
          Promise.reject(new WringerError('environment', { message: 'It is stuck.', hint: ' ' })),
      },
    },
  });

  const workshop = createWringer({ name: 'workshop' })
    .use(kiln({}), loom({}), jam({}), flue({}), damper({}))
    .target('local', {
      mode: 'launch',
      access: 'read-write',
      host: local(),
      drivers: { kiln: () => ({}) },
      launch: () => ({
        command: ['sh', '-c', `echo '{"event":"listening","port":4005}'; exec sleep 60`],
        ready: (line) => (line['event'] === 'listening' ? { web: 'http://127.0.0.1:4005' } : null),
      }),
    })
    .target('jammed', {
      mode: 'launch',
      access: 'read-write',
      host: local(),
      drivers: { jam: () => ({}) },
      launch: () => ({
        command: ['sh', '-c', `echo '{"event":"listening","port":4006}'; exec sleep 60`],
        ready: (line) => (line['event'] === 'listening' ? { web: 'http://127.0.0.1:4006' } : null),
      }),
    })
    .target('blocked', {
      mode: 'launch',
      access: 'read-write',
      host: local(),
      drivers: { flue: () => ({}) },
      launch: () => ({
        command: ['sh', '-c', `echo '{"event":"listening","port":4008}'; exec sleep 60`],
        ready: (line) => (line['event'] === 'listening' ? { web: 'http://127.0.0.1:4008' } : null),
      }),
    })
    .target('stuck', {
      mode: 'launch',
      access: 'read-write',
      host: local(),
      drivers: { damper: () => ({}) },
      launch: () => ({
        command: ['sh', '-c', `echo '{"event":"listening","port":4009}'; exec sleep 60`],
        ready: (line) => (line['event'] === 'listening' ? { web: 'http://127.0.0.1:4009' } : null),
      }),
    })
    .target('cracked', {
      mode: 'launch',
      access: 'read-write',
      host: local(),
      launch: () => ({
        command: ['sh', '-c', `echo '{"event":"listening","port":4007}'; exec sleep 60`],
        ready: () => {
          throw new Error('The glaze is not mixed.');
        },
      }),
    })
    .feature({ name: 'firing', summary: 'Fire a pot', area: 'Kiln' })
    .build();

  // The workshop registry's own session, so its supervisor starts the workshop's targets.
  const workshopShop = await createTestSession({ wringer: workshop });

  const stateDir = join(shop.repo.root, scoped.stateDir);

  // A command that writes nothing leaves no state folder, and the read below still finds it.
  await mkdir(stateDir, { recursive: true });

  return {
    root: shop.repo.root,
    state: shop.state,
    runScoped: (env: Readonly<Record<string, string>>, path: readonly string[]) =>
      shop.dispatch(scoped, path, {}, { ...shop.session, env, target: 'local' }),

    // Every file under the state folder, joined.
    readStateFiles: async (): Promise<string> => {
      const names = await readdir(stateDir, { recursive: true, withFileTypes: true });

      const texts = await Promise.all(
        names
          .filter((entry) => entry.isFile())
          .map((entry) => readFile(join(entry.parentPath, entry.name), 'utf8')),
      );

      return texts.join('\n');
    },
    runWorkshop: (target: string) =>
      workshopShop.dispatch(workshop, ['up'], {}, { ...workshopShop.session, target }),
    readWorkshopLines: () => workshopShop.lines,
    readWorkshopPointers: () => workshopShop.state.readPointers(),
    readInstalls: () => installs,
    readManifest: (runID: string): Promise<unknown> =>
      Bun.file(buildRunPaths(join(shop.repo.root, wringer.stateDir), runID).manifest).json(),
    run: (target: string, path: readonly string[], args: unknown = {}) =>
      shop.dispatch(wringer, path, args, { ...shop.session, target }),

    // The run log an older version wrote, whose first event holds a fingerprint, with the pointer
    // of the target on it.
    writeOutdatedRun: async (target: string, mode: 'launch' | 'attach') => {
      const log = buildRunPaths(join(shop.repo.root, wringer.stateDir), 'old-run').log;

      await mkdir(dirname(log), { recursive: true });

      await writeFile(
        log,
        [
          JSON.stringify({
            type: 'run-started',
            at: '2026-11-04T10:00:00.000Z',
            target,
            mode,
            fingerprint: 'empty',
          }),
          JSON.stringify({
            type: 'scopes-read',
            at: '2026-11-04T10:00:00.500Z',
            featureFingerprints: [],
          }),
          JSON.stringify({ type: 'run-ready', at: '2026-11-04T10:00:01.000Z' }),
          '',
        ].join('\n'),
      );

      await shop.state.writePointers((pointers) => ({
        ...pointers,
        currentRun: { ...pointers.currentRun, [target]: 'old-run' },
      }));
    },

    // The repo's own index bytes and the names of its loose objects.
    readGitState: async () => {
      const index = await readFile(join(shop.repo.root, '.git', 'index'));
      const objects = await readdir(join(shop.repo.root, '.git', 'objects'), { recursive: true });
      const names = await readdir(join(shop.repo.root, '.git'));

      return {
        index: index.toString('base64'),
        objects: objects.toSorted(),
        status: await shop.repo.git('status', '--porcelain'),
        scratch: names.filter((name) => name.startsWith('wringer-tree-')),
      };
    },

    // A call to the run's supervisor gets a short wait for its answer once the deadline passes.
    runWithin: (target: string, path: readonly string[], timeoutMs: number) =>
      shop.dispatch(
        wringer,
        path,
        {},
        {
          ...shop.session,
          target,
          timeoutMs,
          supervisor: {
            ...shop.session.supervisor,
            call: (call) => callSupervisor(call, { cancelWaitMs: 100 }),
          },
        },
      ),

    // The tree read's first git call, `rev-parse --show-toplevel`, waits for the gate, so the
    // deadline passes mid-read. The envelope's SHA read never waits.
    runWithGatedTree: (target: string, timeoutMs: number) => {
      const gitGates: Readonly<Record<string, Promise<unknown>>> = {
        '--show-toplevel': treeGate.promise,
      };

      return shop.dispatch(
        wringer,
        ['up'],
        {},
        {
          ...shop.session,
          target,
          timeoutMs,
          repoHost: {
            ...shop.session.repoHost,
            runGit: async (request) => {
              await gitGates[request.args.at(-1) ?? ''];

              return runGit(request);
            },
          },
        },
      );
    },
    openTreeGate: () => {
      treeGate.resolve(undefined);
    },
    runWithClock: (target: string, path: readonly string[], now: () => Date) =>
      shop.dispatch(wringer, path, {}, { ...shop.session, target, now }),
    runWithClockWithin: (
      target: string,
      path: readonly string[],
      timeoutMs: number,
      now: () => Date,
    ) => shop.dispatch(wringer, path, {}, { ...shop.session, target, timeoutMs, now }),
    runPatientWithClock: async (path: readonly string[], now: () => Date) => {
      const patientShop = await openPatientShop();

      return patientShop.dispatch(
        patient,
        path,
        {},
        { ...patientShop.session, target: 'slow', now },
      );
    },

    // Each request `up` sends to start the patient target's supervisor lands in `patientStarts`.
    runPatientWithin: async (timeoutMs: number | undefined) => {
      const patientShop = await openPatientShop();

      return patientShop.dispatch(
        patient,
        ['up'],
        {},
        {
          ...patientShop.session,
          target: 'slow',
          timeoutMs,
          supervisor: {
            ...patientShop.session.supervisor,
            start: (request) => {
              patientStarts.push(request);

              return patientShop.session.supervisor.start(request);
            },
          },
        },
      );
    },
    readPatientStarts: () => patientStarts.map((request) => request.readyTimeoutMs),
    runWithTimer: (
      target: string,
      path: readonly string[],
      timeoutMs: number,
      wait: (delayMs: number) => Promise<void>,
    ) => shop.dispatch(wringer, path, {}, { ...shop.session, target, timeoutMs, wait }),

    // The supervisor's own stop goes to the socket that closes mid-call, while every other call
    // and the start reach the run's supervisor.
    runWithFailingStop: (
      target: string,
      path: readonly string[],
      timeoutMs: number,
      wait: (delayMs: number) => Promise<void>,
    ) =>
      shop.dispatch(
        wringer,
        path,
        {},
        {
          ...shop.session,
          target,
          timeoutMs,
          wait,
          supervisor: {
            start: shop.session.supervisor.start,
            call: (call) => {
              const routed =
                call.request.method === 'stop' ? { ...call, socket: brokenSocket } : call;

              return shop.session.supervisor.call(routed);
            },
          },
        },
      ),
    waitForTargetLock: (target: string) =>
      shop.state.withTargetLock(target, () => Promise.resolve()),

    // The supervisor's command names no program on this machine, so its spawn fails.
    // The supervisor's command is a shell script, which exits at once as a supervisor that fails
    // before its run is ready does.
    runWithExitingSupervisor: (target: string, script: string) =>
      shop.dispatch(
        wringer,
        ['up'],
        {},
        {
          ...shop.session,
          target,
          supervisor: makeProcessSupervisorPort({
            selfCommand: ['sh', '-c', script, 'supervisor'],
            root: shop.repo.root,
            stateDir: wringer.stateDir,
          }),
        },
      ),

    runWithMissingSupervisor: (target: string, path: readonly string[]) =>
      shop.dispatch(
        wringer,
        path,
        {},
        {
          ...shop.session,
          target,
          supervisor: makeProcessSupervisorPort({
            selfCommand: [join(shop.repo.root, 'no-such-cli')],
            root: shop.repo.root,
            stateDir: wringer.stateDir,
          }),
        },
      ),
  };
}

test('#up reuses the running run of a target, keeping its doctor pass', async () => {
  const ctx = await setupTest();
  const first = await ctx.run('local', ['up']);

  await ctx.run('local', ['doctor']);

  const second = await ctx.run('local', ['up']);
  const reused = await ctx.state.readRun(first.envelope.instance ?? '');

  expect({ data: second.envelope.data, doctor: reused?.doctor }).toStrictEqual({
    data: {
      run: first.envelope.instance,
      target: 'local',
      status: 'running',
      endpoints: { web: 'http://127.0.0.1:4000' },
      services: ['notes/store'],
      reused: true,
    },
    doctor: 'passed',
  });
});

test('#up keeps a live run and its pointer when its supervisor answers the ping too late', async () => {
  const ctx = await setupTest();

  const socket = join(ctx.root, 'late.sock');
  const answer = Promise.withResolvers<null>();
  const transportErrors: unknown[] = [];

  const server = await listenSupervisorSocket({
    path: socket,
    answerRequest: () => answer.promise,
    onTransportError: (error) => {
      transportErrors.push(error);
    },
    onUnfinished: () => {},
  });

  onTestFinished(() => {
    answer.resolve(null);

    return server.close(1000);
  });

  await ctx.state.appendEvent('late-run', {
    type: 'run-started',
    at: '2026-11-04T10:00:00.000Z',
    target: 'local',
    mode: 'launch',
  });

  await ctx.state.appendEvent('late-run', {
    type: 'supervisor-ready',
    at: '2026-11-04T10:00:01.000Z',
    pid: process.pid,
    socket,
  });

  await ctx.state.appendEvent('late-run', { type: 'run-ready', at: '2026-11-04T10:00:02.000Z' });
  await ctx.state.writePointers((current) => ({ ...current, currentRun: { local: 'late-run' } }));

  const result = await ctx.runWithin('local', ['up'], 100);

  await ctx.state.withTargetLock('local', () => Promise.resolve(null));

  const [view, pointers] = await Promise.all([
    ctx.state.readRun('late-run'),
    ctx.state.readPointers(),
  ]);

  expect({
    code: result.envelope.error?.code,
    status: view?.status,
    currentRun: pointers.currentRun,
  }).toStrictEqual({
    code: 'timeout',
    status: 'running',
    currentRun: { local: 'late-run' },
  });
});

test('#up starts a new run once a run that is already stopping has stopped', async () => {
  const ctx = await setupTest();

  const socket = join(ctx.root, 'stopping.sock');

  // As a supervisor whose app crashed: it still answers, and its log tells of the crash only once
  // its cleanup is over.
  const server = await listenSupervisorSocket({
    path: socket,
    answerRequest: async (request) => {
      if (request.method === 'ping') {
        return { pid: process.pid, stopping: true };
      }

      await ctx.state.appendEvent('dying-run', {
        type: 'crashed',
        at: '2026-11-04T10:00:03.000Z',
        reason: 'The app exited with code 7.',
      });

      return { pid: process.pid };
    },
    onTransportError: () => {},
    onUnfinished: () => {},
  });

  onTestFinished(() => server.close(1000));

  await ctx.state.appendEvent('dying-run', {
    type: 'run-started',
    at: '2026-11-04T10:00:00.000Z',
    target: 'local',
    mode: 'launch',
  });

  await ctx.state.appendEvent('dying-run', {
    type: 'supervisor-ready',
    at: '2026-11-04T10:00:01.000Z',
    pid: process.pid,
    socket,
  });

  await ctx.state.appendEvent('dying-run', { type: 'run-ready', at: '2026-11-04T10:00:02.000Z' });
  await ctx.state.writePointers((current) => ({ ...current, currentRun: { local: 'dying-run' } }));

  const result = await ctx.run('local', ['up']);
  const old = await ctx.state.readRun('dying-run');

  expect({
    data: result.envelope.data,
    fresh: result.envelope.instance !== 'dying-run',
    crashReason: old?.crashReason,
  }).toStrictEqual({
    data: expect.objectContaining({ status: 'running', reused: false }),
    fresh: true,
    crashReason: 'The app exited with code 7.',
  });
});

test('#up reports the failed cleanup of a run that is already stopping, and the next #up starts a new run', async () => {
  const ctx = await setupTest();

  const socket = join(ctx.root, 'stopping.sock');

  // As a supervisor whose app crashed: it still answers, and its log tells of the crash only once
  // its cleanup is over.
  const server = await listenSupervisorSocket({
    path: socket,
    answerRequest: async (request) => {
      if (request.method === 'ping') {
        return { pid: process.pid, stopping: true };
      }

      await ctx.state.appendEvent('dying-run', {
        type: 'crashed',
        at: '2026-11-04T10:00:03.000Z',
        reason: 'The app exited with code 7.',
      });

      throw new WringerError('environment', { message: 'The till may still be up.' });
    },
    onTransportError: () => {},
    onUnfinished: () => {},
  });

  onTestFinished(() => server.close(1000));

  await ctx.state.appendEvent('dying-run', {
    type: 'run-started',
    at: '2026-11-04T10:00:00.000Z',
    target: 'local',
    mode: 'launch',
  });

  await ctx.state.appendEvent('dying-run', {
    type: 'supervisor-ready',
    at: '2026-11-04T10:00:01.000Z',
    pid: process.pid,
    socket,
  });

  await ctx.state.appendEvent('dying-run', { type: 'run-ready', at: '2026-11-04T10:00:02.000Z' });
  await ctx.state.writePointers((current) => ({ ...current, currentRun: { local: 'dying-run' } }));

  const failed = await ctx.run('local', ['up']);
  const next = await ctx.run('local', ['up']);

  expect({ failure: failed.envelope.error?.message, next: next.envelope.data }).toStrictEqual({
    failure: 'The till may still be up.',
    next: expect.objectContaining({ status: 'running', reused: false }),
  });
});

test('#up --restart ends the current run and starts a new one', async () => {
  const ctx = await setupTest();
  const first = await ctx.run('local', ['up']);
  const second = await ctx.run('local', ['up'], { restart: true });
  const old = await ctx.state.readRun(first.envelope.instance ?? '');

  expect({
    fresh: second.envelope.instance !== first.envelope.instance,
    old: old?.status,
  }).toStrictEqual({
    fresh: true,
    old: 'ended',
  });
});

test('#up marks a run whose supervisor is gone as crashed, then starts a new run', async () => {
  const ctx = await setupTest();

  await ctx.state.appendEvent('gone-run', {
    type: 'run-started',
    at: '2026-11-04T10:00:00.000Z',
    target: 'local',
    mode: 'launch',
  });

  await ctx.state.appendEvent('gone-run', {
    type: 'supervisor-ready',
    at: '2026-11-04T10:00:01.000Z',
    pid: 1,
    socket: '/nonexistent/wringer.sock',
  });

  await ctx.state.appendEvent('gone-run', { type: 'run-ready', at: '2026-11-04T10:00:02.000Z' });
  await ctx.state.writePointers((current) => ({ ...current, currentRun: { local: 'gone-run' } }));
  await ctx.run('local', ['up']);

  const old = await ctx.state.readRun('gone-run');
  const manifest = await ctx.readManifest('gone-run');

  expect({ log: old?.status, manifest }).toStrictEqual({
    log: 'crashed',
    manifest: expect.objectContaining({ status: 'crashed' }),
  });
});

test('#up keeps the secrets file of the run it reuses', async () => {
  const ctx = await setupTest();
  const first = await ctx.run('local', ['up']);

  const runID = first.envelope.instance ?? '';

  await ctx.state.appendSecret(runID, { name: 'notes.session', value: 'planted-session-value' });
  await ctx.run('local', ['up']);

  const secrets = await ctx.state.readSecrets(runID);

  expect(secrets).toStrictEqual([
    { name: 'notes.session', value: 'planted-session-value', origin: 'collected' },
  ]);
});

test('#up --restart removes the secrets file of the run it ends', async () => {
  const ctx = await setupTest();
  const first = await ctx.run('local', ['up']);

  const runID = first.envelope.instance ?? '';

  await ctx.state.appendSecret(runID, { name: 'notes.session', value: 'planted-session-value' });
  await ctx.run('local', ['up'], { restart: true });

  const secrets = await ctx.state.readSecrets(runID);

  expect(secrets).toStrictEqual([]);
});

test('#up removes the secrets file of a run whose supervisor is gone', async () => {
  const ctx = await setupTest();

  await ctx.state.appendEvent('gone-run', {
    type: 'run-started',
    at: '2026-11-04T10:00:00.000Z',
    target: 'local',
    mode: 'launch',
  });

  await ctx.state.appendEvent('gone-run', {
    type: 'supervisor-ready',
    at: '2026-11-04T10:00:01.000Z',
    pid: 1,
    socket: '/nonexistent/wringer.sock',
  });

  await ctx.state.appendEvent('gone-run', { type: 'run-ready', at: '2026-11-04T10:00:02.000Z' });
  await ctx.state.appendSecret('gone-run', { name: 'notes.session', value: 'planted-gone-value' });
  await ctx.state.writePointers((current) => ({ ...current, currentRun: { local: 'gone-run' } }));
  await ctx.run('local', ['up']);

  const secrets = await ctx.state.readSecrets('gone-run');

  expect(secrets).toStrictEqual([]);
});

test('#up removes the secrets file of a crashed run it replaces', async () => {
  const ctx = await setupTest();

  await ctx.state.appendEvent('crashed-run', {
    type: 'run-started',
    at: '2026-11-04T10:00:00.000Z',
    target: 'local',
    mode: 'launch',
  });

  await ctx.state.appendSecret('crashed-run', {
    name: 'notes.session',
    value: 'planted-crashed-value',
  });

  await ctx.state.appendEvent('crashed-run', {
    type: 'crashed',
    at: '2026-11-04T10:00:01.000Z',
    reason: 'the app exited',
  });

  await ctx.state.writePointers((current) => ({
    ...current,
    currentRun: { local: 'crashed-run' },
  }));

  await ctx.run('local', ['up']);

  const secrets = await ctx.state.readSecrets('crashed-run');

  expect(secrets).toStrictEqual([]);
});

test("#up runs the install of each driver the target configures, and prints the install's event", async () => {
  const ctx = await setupTest();
  const result = await ctx.runWorkshop('local');

  expect({
    exitCode: result.exitCode,
    installs: ctx.readInstalls(),
    lines: ctx.readWorkshopLines().map((line): unknown => JSON.parse(line)),
  }).toStrictEqual({
    exitCode: 0,
    installs: ['kiln'],
    lines: [{ wringer: 2, event: 'kiln-install', data: { build: 'glaze 4' } }],
  });
});

test("#up fails with a driver install's error and hint, and starts no run", async () => {
  const ctx = await setupTest();
  const result = await ctx.runWorkshop('jammed');

  expect({ exitCode: result.exitCode, error: result.envelope.error }).toStrictEqual({
    exitCode: 4,
    error: {
      code: 'environment',
      message: 'The install of glaze 4 failed with exit code 1: no network',
      hint: 'Run `kiln-install glaze`, then run `up` again.',
    },
  });
});

test('#up starts no run when a driver install fails', async () => {
  const ctx = await setupTest();

  await ctx.runWorkshop('jammed');

  const pointers = await ctx.readWorkshopPointers();

  expect(pointers.currentRun['jammed']).toBeUndefined();
});

test('#up reuses a running run without running any driver install', async () => {
  const ctx = await setupTest();

  await ctx.runWorkshop('local');
  await ctx.runWorkshop('local');

  expect(ctx.readInstalls()).toStrictEqual(['kiln']);
});

test('#up fails with an environment error when the app exits before it is ready', async () => {
  const ctx = await setupTest();
  const result = await ctx.run('broken', ['up']);

  expect({
    exitCode: result.exitCode,
    code: result.envelope.error?.code,
    message: result.envelope.error?.message,
  }).toStrictEqual({
    exitCode: 4,
    code: 'environment',
    message: expect.stringContaining('exited with code 3'),
  });
});

test('#up stops a run that becomes ready only after the command missed its deadline', async () => {
  const ctx = await setupTest();

  const answered = Promise.withResolvers<void>();

  // Each readiness wait lasts until `up` has answered with its timeout, so the deadline passes
  // after the run started and before `up` reads it ready, however long the start took.
  await ctx.runWithTimer('slow', ['up'], 1000, () => answered.promise);

  answered.resolve();

  const pointers = await ctx.state.readPointers();

  const runID = pointers.currentRun['slow'] ?? '';

  const status = await waitFor(async () => {
    const view = await ctx.state.readRun(runID);

    invariant(view?.status === 'ended' || view?.status === 'crashed', 'The run has not ended yet.');

    return view.status;
  });

  expect(status).toBe('ended');
});

test('#up gives up on readiness when its clock passes the ready timeout', async () => {
  const ctx = await setupTest();

  let nowMs = Date.parse('2026-03-01T09:00:00.000Z');

  const result = await ctx.runWithClock('slow', ['up'], () => {
    nowMs += 60_000;

    return new Date(nowMs);
  });

  expect(result.envelope.error).toMatchObject({ code: 'timeout' });
});

test('#up waits for the ready line as long as the target sets, past the default', async () => {
  const ctx = await setupTest();

  let nowMs = Date.parse('2026-03-01T09:00:00.000Z');

  const result = await ctx.runPatientWithClock(['up'], () => {
    nowMs += 60_000;

    return new Date(nowMs);
  });

  expect({ exitCode: result.exitCode, status: result.envelope.data }).toStrictEqual({
    exitCode: 0,
    status: {
      run: expect.any(String),
      target: 'slow',
      status: 'running',
      endpoints: { web: expect.any(String) },
      services: [],
      reused: false,
    },
  });
});

test('#up waits for the ready line until the deadline the caller passes, whatever its clock reads', async () => {
  const ctx = await setupTest();

  let nowMs = Date.parse('2026-03-01T09:00:00.000Z');

  const result = await ctx.runWithClockWithin('slow', ['up'], 3_600_000, () => {
    nowMs += 3_600_000;

    return new Date(nowMs);
  });

  expect({ exitCode: result.exitCode, status: result.envelope.data }).toStrictEqual({
    exitCode: 0,
    status: {
      run: expect.any(String),
      target: 'slow',
      status: 'running',
      endpoints: { web: expect.any(String) },
      services: [],
      reused: false,
    },
  });
});

test.each([
  { name: "the target's ready wait", timeoutMs: undefined, expected: 3_600_000 },
  { name: "the caller's deadline", timeoutMs: 7_200_000, expected: 7_200_000 },
])('#up gives the supervisor $name for the ready line', async (row) => {
  const ctx = await setupTest();

  await ctx.runPatientWithin(row.timeoutMs);

  expect(ctx.readPatientStarts()).toStrictEqual([row.expected]);
});

test('#up waits between its readiness reads on the session timer', async () => {
  const ctx = await setupTest();

  const waits: number[] = [];

  await ctx.runWithTimer('slow', ['up'], 10_000, (delayMs) => {
    waits.push(delayMs);

    return Promise.resolve();
  });

  expect(new Set(waits)).toStrictEqual(new Set([50]));
});

test('#up logs a failed stop of the run it abandoned at its deadline to the run', async () => {
  const ctx = await setupTest();

  const answered = Promise.withResolvers<void>();

  // Each readiness wait lasts until `up` has answered with its timeout, so the run has started
  // when `up` abandons it.
  await ctx.runWithFailingStop('slow', ['up'], 1000, () => answered.promise);

  answered.resolve();

  const pointers = await ctx.state.readPointers();

  const events = await waitFor(async () => {
    const read = await ctx.state.readRunEvents(pointers.currentRun['slow'] ?? '');

    invariant(
      read.some((event) => event.type === 'late-failure' && event.code === 'environment'),
      'The late failure has not reached the run log yet.',
    );

    return read;
  });

  expect(events).toContainEqual({
    type: 'late-failure',
    at: expect.any(String),
    command: 'up',
    code: 'environment',
    message: 'The supervisor closed the socket.',
  });
});

test('#up starts no run when its deadline passes while it reads the tree of the worktree', async () => {
  const ctx = await setupTest();

  await ctx.runWithGatedTree('local', 100);

  ctx.openTreeGate();

  await ctx.waitForTargetLock('local');

  const pointers = await ctx.state.readPointers();

  expect(pointers.currentRun['local']).toBeUndefined();
});

test('#up keeps the secrets file of the run it would replace when its deadline passes while it reads the tree of the worktree', async () => {
  const ctx = await setupTest();

  await ctx.state.appendEvent('crashed-run', {
    type: 'run-started',
    at: '2026-11-04T10:00:00.000Z',
    target: 'local',
    mode: 'launch',
  });

  await ctx.state.appendSecret('crashed-run', {
    name: 'notes.session',
    value: 'planted-crashed-value',
  });

  await ctx.state.appendEvent('crashed-run', {
    type: 'crashed',
    at: '2026-11-04T10:00:01.000Z',
    reason: 'the app exited',
  });

  await ctx.state.writePointers((current) => ({
    ...current,
    currentRun: { local: 'crashed-run' },
  }));

  await ctx.runWithGatedTree('local', 100);

  ctx.openTreeGate();

  await ctx.waitForTargetLock('local');

  const secrets = await ctx.state.readSecrets('crashed-run');

  expect(secrets).toStrictEqual([
    { name: 'notes.session', value: 'planted-crashed-value', origin: 'collected' },
  ]);
});

test('#up gives the hint of the driver service that failed to start', async () => {
  const ctx = await setupTest();
  const result = await ctx.runWorkshop('blocked');

  expect(result.envelope.error).toStrictEqual({
    code: 'environment',
    message: expect.stringContaining('The fan of the flue is not installed.'),
    hint: 'Run `flue-install fan`, then run `up` again.',
  });
});

test('#up points at the logs when the hint of the crash is blank', async () => {
  const ctx = await setupTest();
  const result = await ctx.runWorkshop('stuck');

  expect(result.envelope.error?.hint).toMatch(/^Read .*app\.log and supervisor\.log\.$/u);
});

test('#up ends the error with one period when the run crashes for a reason that ends in one', async () => {
  const ctx = await setupTest();
  const result = await ctx.runWorkshop('cracked');

  expect(result.envelope.error?.message).toEndWith(
    "stopped while it started: The app's output could not be logged: wringer failed with an internal error: The glaze is not mixed.",
  );
});

test('#up marks the new run crashed when its supervisor cannot start', async () => {
  const ctx = await setupTest();
  const result = await ctx.runWithMissingSupervisor('local', ['up']);
  const view = await ctx.state.readRun(result.envelope.instance ?? '');

  expect(result.envelope.error?.code).toBe('environment');

  expect({ status: view?.status, crashHint: view?.crashHint }).toStrictEqual({
    status: 'crashed',
    crashHint: expect.stringMatching(/^Check that .*no-such-cli runs from/u),
  });
});

test.each([
  { name: 'an exit code', script: 'echo boom >&2; exit 7', reason: 'code 7' },
  { name: 'a signal', script: 'kill -KILL $$', reason: 'signal SIGKILL' },
  { name: 'a clean exit', script: 'exit 0', reason: 'code 0' },
])(
  '#up fails at once with an environment error when the supervisor exits with $name before its run is ready',
  async (row) => {
    const ctx = await setupTest();

    const started = Date.now();

    const result = await ctx.runWithExitingSupervisor('local', row.script);
    const view = await ctx.state.readRun(result.envelope.instance ?? '');

    expect({
      code: result.envelope.error?.code,
      message: result.envelope.error?.message,
      status: view?.status,
      quick: Date.now() - started < 3000,
    }).toStrictEqual({
      code: 'environment',
      message: expect.stringContaining(row.reason),
      status: 'crashed',
      quick: true,
    });
  },
);

test('#up puts the end of the supervisor log in the error when the supervisor exits early', async () => {
  const ctx = await setupTest();

  const result = await ctx.runWithExitingSupervisor(
    'local',
    'echo "cannot open postgres://app:hunter2@db/x"; exit 1',
  );

  expect({
    code: result.envelope.error?.code,
    message: result.envelope.error?.message,
    hint: result.envelope.error?.hint,
  }).toStrictEqual({
    code: 'environment',
    message: expect.stringContaining(
      'the supervisor exited with code 1 before the run was ready; the end of its log:\ncannot open postgres://[redacted]@db/x',
    ),
    hint: expect.stringContaining('supervisor.log'),
  });
});

test('#up keeps the password out of the error when the log tail starts inside the credentials', async () => {
  const ctx = await setupTest();

  const result = await ctx.runWithExitingSupervisor(
    'local',
    String.raw`echo "cannot open postgres://app:sample-password@db/x"; head -c 16370 /dev/zero | tr "\0" x; echo; exit 1`,
  );

  expect(result.envelope.error?.message).not.toContain('sample-password');
});

test('#up keeps the password out of the error when the whole log tail is one cut line', async () => {
  const ctx = await setupTest();

  const result = await ctx.runWithExitingSupervisor(
    'local',
    String.raw`printf "cannot open postgres://app:sample-password@db/x"; head -c 16360 /dev/zero | tr "\0" x; exit 1`,
  );

  expect(result.envelope.error?.message).not.toContain('sample-password');
});

test('#up refuses an attach target with a usage error naming attach', async () => {
  const ctx = await setupTest();
  const result = await ctx.run('prod', ['up']);

  expect(result.envelope.error).toStrictEqual({
    code: 'usage',
    message: 'Target prod is an attach target.',
    hint: 'Run `attach --target prod`.',
  });
});

test('#up refuses a registry whose feature name holds a declared secret, logging no copy of it', async () => {
  const ctx = await setupTest();
  const result = await ctx.runScoped({ SAMPLE_API_TOKEN: 'planted-scope-token' }, ['up']);
  const files = await ctx.readStateFiles();

  expect({
    code: result.envelope.error?.code,
    message: result.envelope.error?.message,
    instance: result.envelope.instance,
    leaked: files.includes('planted-scope-token'),
  }).toStrictEqual({
    code: 'usage',
    message: expect.stringContaining('holds the secret SAMPLE_API_TOKEN in its name'),
    instance: null,
    leaked: false,
  });
});

test('#up starts the run of a registry whose feature names hold no declared secret', async () => {
  const ctx = await setupTest();
  const result = await ctx.runScoped({ SAMPLE_API_TOKEN: 'unrelated-sample-value' }, ['up']);

  expect(result.envelope.ok).toBe(true);
});

test('#up records the tree of the worktree in the run it starts, and a changed file gives another tree', async () => {
  const ctx = await setupTest();
  const first = await ctx.run('local', ['up']);

  await writeFile(join(ctx.root, 'pay.ts'), 'export const pay = 2;\n');

  const second = await ctx.run('local', ['up'], { restart: true });

  const [before, after] = await Promise.all([
    ctx.state.readRun(first.envelope.instance ?? ''),
    ctx.state.readRun(second.envelope.instance ?? ''),
  ]);

  expect({
    before: before?.tree,
    after: after?.tree,
    differ: before?.tree !== after?.tree,
  }).toStrictEqual({
    before: expect.stringMatching(/^[0-9a-f]{40}$/u),
    after: expect.stringMatching(/^[0-9a-f]{40}$/u),
    differ: true,
  });
});

test('#up leaves the index and the object store of the repo as they were', async () => {
  const ctx = await setupTest();

  await writeFile(join(ctx.root, 'pay.ts'), 'export const pay = 2;\n');

  const before = await ctx.readGitState();

  await ctx.run('local', ['up']);

  const after = await ctx.readGitState();

  expect(after).toStrictEqual(before);
});

test.each([
  {
    command: 'up',
    target: 'local',
    mode: 'launch',
    hint: 'Run `down --target local`, then `up --target local`.',
  },
  {
    command: 'attach',
    target: 'prod',
    mode: 'attach',
    hint: 'Run `detach --target prod`, then `attach --target prod`.',
  },
] as const)(
  'it refuses $command with not-running while the pointer names a run that an older version started',
  async (row) => {
    const ctx = await setupTest();

    await ctx.writeOutdatedRun(row.target, row.mode);

    const result = await ctx.run(row.target, [row.command]);
    const pointers = await ctx.state.readPointers();

    expect({
      code: result.envelope.error?.code,
      hint: result.envelope.error?.hint,
      currentRun: pointers.currentRun[row.target],
    }).toStrictEqual({ code: 'not-running', hint: row.hint, currentRun: 'old-run' });
  },
);

test.each([
  { command: 'down', target: 'local', mode: 'launch' },
  { command: 'detach', target: 'prod', mode: 'attach' },
] as const)('it clears a run that an older version started with $command', async (row) => {
  const ctx = await setupTest();

  await ctx.writeOutdatedRun(row.target, row.mode);

  const result = await ctx.run(row.target, [row.command]);
  const pointers = await ctx.state.readPointers();

  expect({ ok: result.envelope.ok, currentRun: pointers.currentRun }).toStrictEqual({
    ok: true,
    currentRun: {},
  });
});

test('#status refuses nothing, and a drive command refuses with not-running, on a run that an older version started', async () => {
  const ctx = await setupTest();

  await ctx.writeOutdatedRun('local', 'launch');

  const status = await ctx.run('local', ['status']);
  const drive = await ctx.run('local', ['action', 'count']);

  expect({
    status: status.envelope.ok,
    code: drive.envelope.error?.code,
    hint: drive.envelope.error?.hint,
  }).toStrictEqual({
    status: true,
    code: 'not-running',
    hint: 'Run `down --target local`, then `up --target local`.',
  });
});

test('#down stops the run, ends its log and clears the pointer', async () => {
  const ctx = await setupTest();
  const up = await ctx.run('local', ['up']);

  await ctx.run('local', ['down']);

  const [view, pointers] = await Promise.all([
    ctx.state.readRun(up.envelope.instance ?? ''),
    ctx.state.readPointers(),
  ]);

  expect({ status: view?.status, currentRun: pointers.currentRun }).toStrictEqual({
    status: 'ended',
    currentRun: {},
  });
});

test('#down marks a run whose supervisor is gone as crashed and clears the pointer', async () => {
  const ctx = await setupTest();

  await ctx.state.appendEvent('gone-run', {
    type: 'run-started',
    at: '2026-11-04T10:00:00.000Z',
    target: 'local',
    mode: 'launch',
  });

  await ctx.state.appendEvent('gone-run', {
    type: 'supervisor-ready',
    at: '2026-11-04T10:00:01.000Z',
    pid: 1,
    socket: '/nonexistent/wringer.sock',
  });

  await ctx.state.appendEvent('gone-run', { type: 'run-ready', at: '2026-11-04T10:00:02.000Z' });
  await ctx.state.writePointers((current) => ({ ...current, currentRun: { local: 'gone-run' } }));

  const result = await ctx.run('local', ['down']);

  const [view, pointers] = await Promise.all([
    ctx.state.readRun('gone-run'),
    ctx.state.readPointers(),
  ]);

  expect({
    data: result.envelope.data,
    status: view?.status,
    currentRun: pointers.currentRun,
  }).toStrictEqual({
    data: { run: 'gone-run', stopped: false },
    status: 'crashed',
    currentRun: {},
  });
});

test('#down keeps a live run and its pointer when its supervisor answers too late', async () => {
  const ctx = await setupTest();

  const socket = join(ctx.root, 'late.sock');
  const answer = Promise.withResolvers<null>();
  const transportErrors: unknown[] = [];

  const server = await listenSupervisorSocket({
    path: socket,
    answerRequest: () => answer.promise,
    onTransportError: (error) => {
      transportErrors.push(error);
    },
    onUnfinished: () => {},
  });

  onTestFinished(() => {
    answer.resolve(null);

    return server.close(1000);
  });

  await ctx.state.appendEvent('late-run', {
    type: 'run-started',
    at: '2026-11-04T10:00:00.000Z',
    target: 'local',
    mode: 'launch',
  });

  await ctx.state.appendEvent('late-run', {
    type: 'supervisor-ready',
    at: '2026-11-04T10:00:01.000Z',
    pid: process.pid,
    socket,
  });

  await ctx.state.appendEvent('late-run', { type: 'run-ready', at: '2026-11-04T10:00:02.000Z' });
  await ctx.state.writePointers((current) => ({ ...current, currentRun: { local: 'late-run' } }));

  const result = await ctx.runWithin('local', ['down'], 100);

  await ctx.state.withTargetLock('local', () => Promise.resolve(null));

  const [view, pointers] = await Promise.all([
    ctx.state.readRun('late-run'),
    ctx.state.readPointers(),
  ]);

  expect({
    code: result.envelope.error?.code,
    status: view?.status,
    currentRun: pointers.currentRun,
  }).toStrictEqual({
    code: 'timeout',
    status: 'running',
    currentRun: { local: 'late-run' },
  });
});

test('#down on a target with no run reports that it stopped nothing', async () => {
  const ctx = await setupTest();
  const result = await ctx.run('local', ['down']);

  expect(result.envelope.data).toStrictEqual({ run: null, stopped: false });
});

test('#detach ends the run of an attach target', async () => {
  const ctx = await setupTest();
  const attach = await ctx.run('prod', ['attach']);

  await ctx.run('prod', ['detach']);

  const view = await ctx.state.readRun(attach.envelope.instance ?? '');

  expect(view?.status).toBe('ended');
});

test('#attach refuses an endpoint that holds URL credentials without printing them', async () => {
  const ctx = await setupTest();
  const result = await ctx.run('credentialed', ['attach']);

  expect({
    code: result.envelope.error?.code,
    message: result.envelope.error?.message,
    leaked: JSON.stringify(result.envelope).includes('planted-pass-word'),
  }).toStrictEqual({
    code: 'environment',
    message: expect.stringContaining('The endpoint web holds URL credentials.'),
    leaked: false,
  });
});
