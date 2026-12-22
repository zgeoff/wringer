import { expect, mock, test } from 'bun:test';
import { once } from 'node:events';
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHostUploader } from '../evidence/create-host-uploader.ts';
import { writeNewFile } from '../file-system/write-new-file.ts';
import { runGit } from '../git/run-git.ts';
import { callSupervisor } from '../supervisor/call-supervisor.ts';
import { createShopWringer } from '../test-utils/create-shop-wringer.ts';
import { createTestSession } from '../test-utils/create-test-session.ts';
import { parsePublishedEnvelope } from '../test-utils/parse-published-envelope.ts';
import type { Session } from '../types.ts';
import { WringerError } from '../wringer-error.ts';

async function setupTest() {
  const wringer = createShopWringer();

  const shop = await createTestSession({
    wringer,
    env: { SHOP_API_TOKEN: 'planted-shop-token' },
  });

  const stateDir = join(shop.repo.root, wringer.stateDir);
  const evidenceWrites = mock(writeNewFile);
  const supervisorCalls = mock(callSupervisor);
  const order: string[] = [];

  return {
    // Every file wringer keeps for an upload or a report: the run's features folders and logs, the
    // payloads and the late failures. The app's own log and the secrets file stay out.
    readSinks: async (): Promise<string> => {
      const names = await readdir(stateDir, { recursive: true });

      const sinks = names.filter(
        (name) =>
          /(?:^|\/)features\//u.test(name) ||
          name.endsWith('/log.ndjson') ||
          name.startsWith('payloads/') ||
          name === 'late-failures.ndjson',
      );

      const texts = await Promise.all(
        sinks.map(async (name) => {
          const info = await stat(join(stateDir, name));

          return info.isFile() ? readFile(join(stateDir, name), 'utf8') : '';
        }),
      );

      return texts.join('\n');
    },
    readSecretsFile: (runID: string) =>
      readFile(join(stateDir, 'runs', runID, 'secrets.ndjson'), 'utf8'),
    statSecretsFile: (runID: string) => stat(join(stateDir, 'runs', runID, 'secrets.ndjson')),
    root: shop.repo.root,

    // A file where the payload folder goes makes the folder impossible to create.
    blockPayloadFolder: async () => {
      await mkdir(stateDir, { recursive: true });
      await writeFile(join(stateDir, 'payloads'), 'not a folder\n');
    },
    runWithEnv: (
      env: Readonly<Record<string, string>>,
      target: string | undefined,
      path: readonly string[],
      args: unknown = {},
    ) => shop.dispatch(wringer, path, args, { ...shop.session, env, target }),
    evidenceWrites,
    supervisorCalls,
    runRecordingCalls: (path: readonly string[]) =>
      shop.dispatch(
        wringer,
        path,
        {},
        {
          ...shop.session,
          target: 'local',
          supervisor: { ...shop.session.supervisor, call: supervisorCalls },
        },
      ),

    order,

    // Each service call settles 300 ms after the command's 50 ms deadline, as a browser does once it
    // has closed the page of a cancelled action.
    runWithSlowCancel: (
      path: readonly string[],
      cancelFailure = new WringerError('timeout', { message: 'The page closed.' }),
      earlyFailures: WringerError[] = [],
    ) =>
      shop.dispatch(
        wringer,
        path,
        {},
        {
          ...shop.session,
          target: 'local',
          timeoutMs: 50,
          supervisor: {
            ...shop.session.supervisor,

            // Each early failure answers one call at once, before the deadline.
            call: async (call) => {
              const early = earlyFailures.shift();

              if (early !== undefined) {
                throw early;
              }

              await once(call.signal, 'abort');
              await once(AbortSignal.timeout(300), 'abort');

              order.push('call settled');
              throw cancelFailure;
            },
          },
        },
      ),
    runRecordingWrites: (path: readonly string[]) =>
      shop.dispatch(
        wringer,
        path,
        {},
        {
          ...shop.session,
          target: 'local',
          repoHost: { ...shop.session.repoHost, writeNewFile: evidenceWrites },
        },
      ),
    lines: shop.lines,
    state: shop.state,
    run: (target: string, path: readonly string[], args: unknown = {}) =>
      shop.dispatch(wringer, path, args, { ...shop.session, target }),
    runDescribed: (
      path: readonly string[],
      args: unknown,
      describeArgIssues: NonNullable<Session['describeArgIssues']>,
    ) =>
      shop.dispatch(wringer, path, args, { ...shop.session, target: 'local', describeArgIssues }),
    runWithin: (timeoutMs: number, path: readonly string[], args: unknown) =>
      shop.dispatch(wringer, path, args, { ...shop.session, target: 'local', timeoutMs }),

    // Runs the command with a git that records each call's arguments, for both ways git is read.
    runCountingGit: async (path: readonly string[], args: unknown) => {
      const git: (readonly string[])[] = [];

      const result = await shop.dispatch(wringer, path, args, {
        ...shop.session,
        target: 'local',
        repoHost: {
          ...shop.session.repoHost,
          runGit: (request) => {
            git.push(request.args);

            return runGit(request);
          },
          runGitBytes: (request) => {
            git.push(request.args);

            return shop.session.repoHost.runGitBytes(request);
          },
        },
      });

      return { result, git };
    },
    runOnPointers: (path: readonly string[], args: unknown = {}) =>
      shop.dispatch(wringer, path, args, shop.session),
    runWithChecks: (
      path: readonly string[],
      args: unknown,
      checks: Partial<Pick<Session, 'expectData' | 'get' | 'env' | 'keepsDataWhole'>>,
    ) => shop.dispatch(wringer, path, args, { ...shop.session, target: 'local', ...checks }),
    runAsFeature: (feature: string, path: readonly string[], args: unknown) =>
      shop.dispatch(wringer, path, args, { ...shop.session, target: 'local', feature }),
  };
}

test('it answers an unknown command with a usage error and exit code 2', async () => {
  const ctx = await setupTest();
  const result = await ctx.run('local', ['teleport']);

  expect({ exitCode: result.exitCode, error: result.envelope.error }).toStrictEqual({
    exitCode: 2,
    error: { code: 'usage', message: 'There is no command `teleport`.', hint: null },
  });
});

test('it writes a command evidence through the session repo host', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);
  await ctx.runRecordingWrites(['action', 'receipt']);

  expect(ctx.evidenceWrites.mock.calls.map(([path]) => path)).toStrictEqual([
    expect.stringMatching(/-receipt\.txt$/u),
  ]);
});

test('it answers arguments that fail the schema with a usage error and the path of each problem', async () => {
  const ctx = await setupTest();
  const result = await ctx.run('local', ['use'], { feature: 7 });

  expect({ exitCode: result.exitCode, error: result.envelope.error }).toStrictEqual({
    exitCode: 2,
    error: {
      code: 'usage',
      message:
        'The arguments are not valid: feature: Invalid input: expected string, received number',
      hint: null,
      issues: [{ path: ['feature'], message: 'Invalid input: expected string, received number' }],
    },
  });
});

test('it answers arguments that fail the schema with the usage error the session builds', async () => {
  const ctx = await setupTest();

  const described: unknown[] = [];

  const result = await ctx.runDescribed(['use'], { feature: 7 }, (path, issues) => {
    described.push({ path, issues });

    return new WringerError('usage', {
      message: '--feature: Give it text.',
      hint: 'Run `shop use --help` to see its arguments.',
      issues: [{ flag: '--feature', message: 'Give it text.' }],
    });
  });

  expect({ described, error: result.envelope.error }).toStrictEqual({
    described: [
      {
        path: ['use'],
        issues: [{ path: ['feature'], message: 'Invalid input: expected string, received number' }],
      },
    ],
    error: {
      code: 'usage',
      message: '--feature: Give it text.',
      hint: 'Run `shop use --help` to see its arguments.',
      issues: [{ flag: '--feature', message: 'Give it text.' }],
    },
  });
});

test('it refuses a feature flag the feature map lacks before the command runs', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.runAsFeature('../../escape', ['notes', 'add'], { text: 'pay' });

  expect({
    exitCode: result.exitCode,
    code: result.envelope.error?.code,
    feature: result.envelope.feature,
  }).toStrictEqual({ exitCode: 2, code: 'usage', feature: null });
});

test('it names no run in the envelope of a move to a target with none', async () => {
  const ctx = await setupTest();

  await ctx.runOnPointers(['up']);

  const result = await ctx.runOnPointers(['use'], { target: 'prod' });

  expect({
    target: result.envelope.target,
    instance: result.envelope.instance,
    cursors: result.envelope.cursors,
  }).toStrictEqual({ target: 'prod', instance: null, cursors: {} });
});

test('it writes an envelope that parses against the published schema', async () => {
  const ctx = await setupTest();
  const result = await ctx.run('local', ['status']);

  expect(parsePublishedEnvelope(JSON.stringify(result.envelope))).toStrictEqual({
    valid: true,
    errors: [],
  });
});

test('it refuses a drive command on a target with no running run, with exit code 3', async () => {
  const ctx = await setupTest();
  const result = await ctx.run('local', ['notes', 'list']);

  expect({ exitCode: result.exitCode, error: result.envelope.error }).toStrictEqual({
    exitCode: 3,
    error: {
      code: 'not-running',
      message: 'Target local has no running run.',
      hint: 'Run `up --target local` first.',
    },
  });
});

test('it runs a drive command, and warns with no-doctor, on a run whose doctor never ran', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);

  const result = await ctx.run('local', ['notes', 'list']);

  expect({
    exitCode: result.exitCode,
    ok: result.envelope.ok,
    data: result.envelope.data,
    warnings: result.envelope.warnings,
  }).toStrictEqual({
    exitCode: 0,
    ok: true,
    data: { notes: [] },
    warnings: [
      {
        code: 'no-doctor',
        message: 'The doctor has not run on this run.',
        hint: 'Run `doctor --target local`, and fix what it reports.',
      },
    ],
  });
});

test('it gives no warning to a command that needs no doctor, on a run whose doctor never ran', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);

  const result = await ctx.run('local', ['status']);

  expect(result.envelope.warnings).toStrictEqual([]);
});

test('it runs a driver command through the run supervisor once the doctor passed', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);
  await ctx.run('local', ['notes', 'add'], { text: 'buy milk' });

  const result = await ctx.run('local', ['notes', 'list']);

  expect({ ok: result.envelope.ok, data: result.envelope.data }).toStrictEqual({
    ok: true,
    data: { notes: ['buy milk'] },
  });
});

test.each([
  { name: 'a driver command', path: ['notes', 'list'], drive: true },
  { name: 'an action', path: ['action', 'count'], drive: true },
  { name: 'a repo command', path: ['stock'], drive: true },
  { name: '`features`', path: ['features'], drive: true },
  { name: '`status`', path: ['status'], drive: false },
  { name: '`doctor`', path: ['doctor'], drive: false },
])('it logs the envelope of $name with drive $drive', async (row) => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);

  const result = await ctx.run('local', row.path);
  const events = await ctx.state.readRunEvents(result.envelope.instance ?? '');

  expect(events.at(-1)).toMatchObject({ type: 'envelope', drive: row.drive });
});

test('it runs a drive command after the working tree changed, with no warning', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  await writeFile(join(ctx.root, 'cart.ts'), 'export const total = 0;\n');

  const result = await ctx.run('local', ['notes', 'list']);

  expect({ ok: result.envelope.ok, warnings: result.envelope.warnings }).toStrictEqual({
    ok: true,
    warnings: [],
  });
});

test('it reads only the HEAD commit from git for a drive command, and never the index or the worktree', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.runCountingGit(['notes', 'add'], { text: 'buy milk' });

  expect({ ok: result.result.envelope.ok, git: result.git }).toStrictEqual({
    ok: true,
    git: [['rev-parse', '--short', 'HEAD']],
  });
});

test('it streams one NDJSON event per doctor check, each in the published schema', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  expect(ctx.lines.map((line): unknown => JSON.parse(line))).toStrictEqual([
    {
      wringer: 2,
      event: 'check',
      data: {
        name: 'notes.store',
        status: 'passed',
        durationMs: expect.any(Number),
        code: null,
        message: null,
      },
    },
  ]);
});

test('it times out a command past its deadline with exit code 5', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['action', 'hang']);

  expect({ exitCode: result.exitCode, code: result.envelope.error?.code }).toStrictEqual({
    exitCode: 5,
    code: 'timeout',
  });
});

test("it writes a failure that a timed-out command's work hits after the answer to the run's log", async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['action', 'linger']);

  await result.late;

  const events = await ctx.state.readRunEvents(result.envelope.instance ?? '');

  expect({ code: result.envelope.error?.code, last: events.at(-1) }).toStrictEqual({
    code: 'timeout',
    last: {
      type: 'late-failure',
      at: expect.any(String),
      command: 'action.linger',
      code: 'internal',
      message: 'wringer failed with an internal error: The cleanup could not stop the remote work.',
    },
  });
});

test('it writes a late failure of a command that ran with no run to the late-failure log', async () => {
  const ctx = await setupTest();
  const result = await ctx.runWithin(50, ['recount'], {});

  await result.late;

  const log = await readFile(ctx.state.paths.lateFailures, 'utf8');

  const logged: unknown = JSON.parse(log);

  expect({ code: result.envelope.error?.code, log: logged }).toStrictEqual({
    code: 'timeout',
    log: {
      type: 'late-failure',
      at: expect.any(String),
      command: 'recount',
      code: 'internal',
      message: 'wringer failed with an internal error: The recount lost its place.',
    },
  });
});

test('it writes no event that a timed-out command emits after the answer', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  const before = ctx.lines.length;

  const result = await ctx.run('local', ['action', 'linger']);

  await result.late;

  expect(ctx.lines.slice(before)).toStrictEqual([]);
});

test('it turns a plain thrown error into an internal error with exit code 4', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['action', 'crash']);

  expect({ exitCode: result.exitCode, error: result.envelope.error }).toStrictEqual({
    exitCode: 4,
    error: {
      code: 'internal',
      message: 'wringer failed with an internal error: cannot read the cart',
      hint: null,
    },
  });
});

test('it keeps the evidence of a drive that failed in its envelope', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['action', 'crash']);

  expect(result.envelope.evidence).toStrictEqual([
    {
      kind: 'note',
      path: expect.stringMatching(/cart\.txt$/u),
      sha256: expect.any(String),
      scrub: 'text',
    },
  ]);
});

test('it answers with an internal error when the envelope is too large for the log', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['action', 'hoard']);

  expect({
    exitCode: result.exitCode,
    code: result.envelope.error?.code,
    evidence: result.envelope.evidence.length,
  }).toStrictEqual({ exitCode: 4, code: 'internal', evidence: 400 });
});

test('it answers with an internal error when the data has no JSON form', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['action', 'tally']);

  expect({
    exitCode: result.exitCode,
    code: result.envelope.error?.code,
    data: result.envelope.data,
  }).toStrictEqual({ exitCode: 4, code: 'internal', data: null });
});

test("it writes an internal error's stack to the run's log", async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['action', 'crash']);
  const events = await ctx.state.readRunEvents(result.envelope.instance ?? '');

  expect(events).toPartiallyContain({
    type: 'internal-error',
    command: 'action.crash',
    stack: expect.stringContaining('TypeError: cannot read the cart'),
  });
});

test('it moves data over the cap to an evidence file and marks the envelope truncated', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['action', 'flood']);

  const payload: unknown = await Bun.file(
    join(ctx.root, result.envelope.truncatedPath ?? ''),
  ).json();

  expect({
    truncated: result.envelope.truncated,
    data: result.envelope.data,
    payload,
  }).toStrictEqual({ truncated: true, data: null, payload: { text: 'x'.repeat(40 * 1024) } });
});

test('it refuses an action on a target it does not run on, with exit code 3', async () => {
  const ctx = await setupTest();

  await ctx.run('prod', ['attach']);
  await ctx.run('prod', ['doctor']);

  const result = await ctx.run('prod', ['action', 'local-only']);

  expect({ exitCode: result.exitCode, code: result.envelope.error?.code }).toStrictEqual({
    exitCode: 3,
    code: 'target-not-allowed',
  });
});

test('it refuses an action on a target it does not run on before it asks for a run', async () => {
  const ctx = await setupTest();
  const result = await ctx.run('prod', ['action', 'local-only']);

  expect(result.envelope.error).toStrictEqual({
    code: 'target-not-allowed',
    message: '`action local-only` runs only on local.',
    hint: 'Run `use --target <target>` with one of them, then run `action local-only` again.',
  });
});

test('it fails a raw exec that exits non-zero with check-failed and exit code 1', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['exec'], { argv: ['sh', '-c', 'echo nope; exit 3'] });

  expect({
    exitCode: result.exitCode,
    code: result.envelope.error?.code,
    data: result.envelope.data,
  }).toStrictEqual({
    exitCode: 1,
    code: 'check-failed',
    data: { exitCode: 3, stdout: 'nope\n', stderr: '' },
  });
});

test('it caps the data of a failed exec and still answers with its envelope', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['exec'], {
    argv: ['sh', '-c', 'yes x | head -c 100000; exit 2'],
  });

  expect({
    exitCode: result.exitCode,
    code: result.envelope.error?.code,
    truncated: result.envelope.truncated,
    data: result.envelope.data,
  }).toStrictEqual({ exitCode: 1, code: 'check-failed', truncated: true, data: null });
});

test('it keeps a drive under the feature it started with when `use` moves on meanwhile', async () => {
  const ctx = await setupTest();

  const directory = join(ctx.root, '.wringer');

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);
  await ctx.run('local', ['use'], { feature: 'checkout' });

  Bun.spawnSync(['mkfifo', join(directory, 'entered'), join(directory, 'gate')]);

  const paused = ctx.run('local', ['action', 'pause'], { directory });

  await readFile(join(directory, 'entered'), 'utf8');

  await ctx.run('local', ['use'], { feature: 'search' });

  await writeFile(join(directory, 'gate'), 'go\n');

  const result = await paused;

  expect({ exitCode: result.exitCode, feature: result.envelope.feature }).toStrictEqual({
    exitCode: 0,
    feature: 'checkout',
  });
});

test('it fails an exec of a missing command with an environment error and exit code 4', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['exec'], { argv: ['shop-no-such-tool'] });

  expect({ exitCode: result.exitCode, code: result.envelope.error?.code }).toStrictEqual({
    exitCode: 4,
    code: 'environment',
  });
});

test('it refuses a write action on a read-only target with exit code 3 and the target hint', async () => {
  const ctx = await setupTest();

  await ctx.run('prod', ['attach']);
  await ctx.run('prod', ['doctor']);

  const result = await ctx.run('prod', ['action', 'seed']);

  expect({ exitCode: result.exitCode, error: result.envelope.error }).toStrictEqual({
    exitCode: 3,
    error: {
      code: 'read-only',
      message: '`action seed` is a write, and target prod is read-only.',
      hint: 'prod is read-only: reproduce it on local.',
    },
  });
});

test('it refuses a repo command with no declared effect on a read-only target', async () => {
  const ctx = await setupTest();

  await ctx.run('prod', ['attach']);
  await ctx.run('prod', ['doctor']);

  const result = await ctx.run('prod', ['restock']);

  expect({ exitCode: result.exitCode, error: result.envelope.error }).toStrictEqual({
    exitCode: 3,
    error: {
      code: 'read-only',
      message: '`restock` is a write, and target prod is read-only.',
      hint: 'prod is read-only: reproduce it on local.',
    },
  });
});

test('it runs a repo command that needs no run on a target with no run', async () => {
  const ctx = await setupTest();
  const result = await ctx.run('local', ['stock']);

  expect({ exitCode: result.exitCode, data: result.envelope.data }).toStrictEqual({
    exitCode: 0,
    data: { text: '12' },
  });
});

test("it gives a repo command that needs no run the running run's services", async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);
  await ctx.run('local', ['action', 'seed']);

  const result = await ctx.run('local', ['shelf']);

  expect({ exitCode: result.exitCode, data: result.envelope.data }).toStrictEqual({
    exitCode: 0,
    data: { count: 1 },
  });
});

test("it reaches a driver's service through the session's supervisor port", async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  const calledAtMs = Date.now();

  await ctx.runRecordingCalls(['shelf']);

  expect(ctx.supervisorCalls).toHaveBeenCalledWith(
    expect.objectContaining({
      request: {
        service: 'notes/store',
        method: 'list',
        args: null,
        deadlineAt: expect.toBeWithin(calledAtMs, calledAtMs + 3_600_000),
      },
    }),
  );
});

test('it answers a timeout only after the service call that the deadline cancelled has settled', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.runWithSlowCancel(['shelf']);

  ctx.order.push('answered');

  expect({ code: result.envelope.error?.code, order: ctx.order }).toStrictEqual({
    code: 'timeout',
    order: ['call settled', 'answered'],
  });
});

test('it answers a timeout, not the failure of a call the command handled before its deadline', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.runWithSlowCancel(['recheck'], undefined, [
    new WringerError('check-failed', { message: 'The shelf was out of order.' }),
  ]);

  expect({ exitCode: result.exitCode, code: result.envelope.error?.code }).toStrictEqual({
    exitCode: 5,
    code: 'timeout',
  });
});

test('it answers a command that timed out with the failure of a cancel that could not stop its call', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.runWithSlowCancel(
    ['shelf'],
    new WringerError('environment', {
      message: 'The page did not close, so its action may still run.',
    }),
  );

  expect({ exitCode: result.exitCode, error: result.envelope.error }).toStrictEqual({
    exitCode: 4,
    error: expect.objectContaining({
      code: 'environment',
      message: expect.stringContaining('The page did not close, so its action may still run.'),
    }),
  });
});

test('it refuses a driver call from a repo command that needs no run while no run is up', async () => {
  const ctx = await setupTest();
  const result = await ctx.run('local', ['shelf']);

  expect({ exitCode: result.exitCode, code: result.envelope.error?.code }).toStrictEqual({
    exitCode: 3,
    code: 'not-running',
  });
});

test('it runs a declared read-only action on a read-only target', async () => {
  const ctx = await setupTest();

  await ctx.run('prod', ['attach']);
  await ctx.run('prod', ['doctor']);

  const result = await ctx.run('prod', ['action', 'count']);

  expect({ exitCode: result.exitCode, data: result.envelope.data }).toStrictEqual({
    exitCode: 0,
    data: { count: 0 },
  });
});

test('it refuses a write inside an action that declared a read, at the client call', async () => {
  const ctx = await setupTest();

  await ctx.run('prod', ['attach']);
  await ctx.run('prod', ['doctor']);

  const result = await ctx.run('prod', ['action', 'sneak']);

  expect({ exitCode: result.exitCode, error: result.envelope.error }).toStrictEqual({
    exitCode: 3,
    error: {
      code: 'read-only',
      message: 'notes add sneaky is a write, and the target is read-only.',
      hint: 'prod is read-only: reproduce it on local.',
    },
  });
});

test('it refuses a raw exec on a read-only target with exit code 3 and the target hint', async () => {
  const ctx = await setupTest();

  await ctx.run('prod', ['attach']);
  await ctx.run('prod', ['doctor']);

  const result = await ctx.run('prod', ['exec'], { argv: ['ls'] });

  expect({ exitCode: result.exitCode, error: result.envelope.error }).toStrictEqual({
    exitCode: 3,
    error: {
      code: 'read-only',
      message: '`exec` is a write, and target prod is read-only.',
      hint: 'prod is read-only: reproduce it on local.',
    },
  });
});

test('it runs a driver call the read-only target grants', async () => {
  const ctx = await setupTest();

  await ctx.run('prod', ['attach']);
  await ctx.run('prod', ['doctor']);

  const result = await ctx.run('prod', ['notes', 'add'], { text: 'granted' });

  expect({ exitCode: result.exitCode, data: result.envelope.data }).toStrictEqual({
    exitCode: 0,
    data: { count: 1 },
  });
});

test('it gives the package hint when a read-only target sets none', async () => {
  const ctx = await setupTest();

  await ctx.run('archive', ['attach']);
  await ctx.run('archive', ['doctor']);

  const result = await ctx.run('archive', ['exec'], { argv: ['ls'] });

  expect(result.envelope.error?.hint).toBe(
    'This target is read-only. Stop and report the write you needed.',
  );
});

test('it keeps a declared secret out of an action result', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['action', 'echo'], {
    text: 'the key is planted-shop-token',
  });

  expect(result.envelope.data).toStrictEqual({ text: 'the key is [redacted:SHOP_API_TOKEN]' });
});

test('it keeps a declared secret out of a stream event', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);
  await ctx.run('local', ['action', 'echo'], { text: 'the key is planted-shop-token' });

  expect(ctx.lines.filter((line) => line.includes('"echoed"'))).toStrictEqual([
    '{"wringer":2,"event":"echoed","data":{"text":"the key is [redacted:SHOP_API_TOKEN]"}}',
  ]);
});

test('it keeps a declared secret out of the error an action throws', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['action', 'echo-fail'], { text: 'planted-shop-token' });

  expect({ error: result.envelope.error, data: result.envelope.data }).toStrictEqual({
    error: {
      code: 'check-failed',
      message: 'The shelf said [redacted:SHOP_API_TOKEN].',
      hint: 'Try again after [redacted:SHOP_API_TOKEN] changes.',
    },
    data: { said: '[redacted:SHOP_API_TOKEN]' },
  });
});

test('it returns data over the cap whole beside the envelope, without the declared secret', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['action', 'echo-flood'], { text: 'planted-shop-token' });

  const text = JSON.stringify(result.data);

  expect({
    data: result.envelope.data,
    isOverCap: text.length > 32 * 1024,
    held: text.includes('planted-shop-token'),
  }).toStrictEqual({ data: null, isOverCap: true, held: false });
});

test('it answers with data over the cap in the envelope and writes no payload file for a caller that keeps the data whole', async () => {
  const ctx = await setupTest();

  await ctx.blockPayloadFolder();

  const result = await ctx.runWithChecks(
    ['echo-runless-flood'],
    { text: 'pears' },
    { keepsDataWhole: true },
  );

  expect({
    ok: result.envelope.ok,
    truncatedPath: result.envelope.truncatedPath,
    data: result.envelope.data,
    evidence: result.envelope.evidence,
  }).toStrictEqual({
    ok: true,
    truncatedPath: undefined,
    data: { text: `${'x'.repeat(40 * 1024)}pears` },
    evidence: [],
  });
});

test("it leaves the data out of the run's log for a caller that keeps the data whole", async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.runWithChecks(['action', 'flood'], {}, { keepsDataWhole: true });
  const events = await ctx.state.readRunEvents(result.envelope.instance ?? '');

  expect(events.at(-1)).toMatchObject({
    type: 'envelope',
    envelope: { command: 'action.flood', ok: true, data: null },
  });
});

test('it writes an over-cap payload file without the declared secret', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['action', 'echo-flood'], { text: 'planted-shop-token' });
  const payload = await readFile(join(ctx.root, result.envelope.truncatedPath ?? ''), 'utf8');

  expect({
    truncated: result.envelope.truncated,
    held: payload.includes('planted-shop-token'),
  }).toStrictEqual({
    truncated: true,
    held: false,
  });
});

test('it keeps a declared secret out of the run log, the features folder and the payloads', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);
  await ctx.run('local', ['action', 'echo'], { text: 'planted-shop-token' });
  await ctx.run('local', ['action', 'echo-fail'], { text: 'planted-shop-token' });
  await ctx.run('local', ['action', 'echo-flood'], { text: 'planted-shop-token' });

  const sinks = await ctx.readSinks();

  expect({
    leaked: sinks.includes('planted-shop-token'),
    kept: sinks.includes('[redacted:SHOP_API_TOKEN]'),
  }).toStrictEqual({ leaked: false, kept: true });
});

test('it keeps a driver config secret and a URL password out of an action result', async () => {
  const ctx = await setupTest();

  await ctx.run('secured', ['up']);
  await ctx.run('secured', ['doctor']);

  const basic = Buffer.from('shopper:driver-url-pass').toString('base64');

  const result = await ctx.run('secured', ['action', 'echo'], {
    text: `driver-config-token driver-url-pass Basic ${basic}`,
  });

  expect(result.envelope.data).toStrictEqual({
    text: `[redacted:notes.apiToken] [redacted:notes.url] Basic [redacted:notes.url]${basic.slice(Math.floor(23 / 3) * 4)}`,
  });
});

test('it keeps the driver config secrets of a target in the secrets file for the run', async () => {
  const ctx = await setupTest();
  const up = await ctx.run('secured', ['up']);

  const runID = up.envelope.instance ?? '';

  await ctx.run('secured', ['doctor']);
  await ctx.run('secured', ['action', 'echo'], { text: 'hello' });

  const kept = await ctx.readSecretsFile(runID);

  expect([...new Set(kept.split('\n').filter((line) => line !== ''))].toSorted()).toStrictEqual([
    '{"name":"notes.apiToken","value":"driver-config-token"}',
    '{"name":"notes.url","value":"driver-url-pass"}',
    '{"name":"notes.url","value":"shopper:driver-url-pass"}',
  ]);
});

test('it keeps the driver config secrets out of every sink of a run', async () => {
  const ctx = await setupTest();

  await ctx.run('secured', ['up']);
  await ctx.run('secured', ['doctor']);

  await ctx.run('secured', ['action', 'echo'], {
    text: 'driver-config-token driver-url-pass shopper:driver-url-pass',
  });

  const sinks = await ctx.readSinks();

  expect({
    token: sinks.includes('driver-config-token'),
    password: sinks.includes('driver-url-pass'),
  }).toStrictEqual({ token: false, password: false });
});

test('it scrubs a value a driver collects at runtime in a later command', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);
  await ctx.run('local', ['action', 'learn'], { text: 'planted-session-value' });

  const later = await ctx.run('local', ['action', 'echo'], {
    text: 'session planted-session-value ok',
  });

  expect(later.envelope.data).toStrictEqual({ text: 'session [redacted:notes.session] ok' });
});

test('it files a verdict and its evidence under the feature after a driver learns the same word', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['use'], { feature: 'checkout' });
  await ctx.run('local', ['action', 'learn'], { text: 'checkout' });

  const echoed = await ctx.run('local', ['action', 'echo'], { text: 'the cart' });
  const done = await ctx.run('local', ['done'], { checked: 'Echoed the cart.' });
  const isKept = await Bun.file(join(ctx.root, echoed.envelope.evidence[0]?.path ?? '')).exists();

  expect({ data: done.envelope.data, isKept }).toStrictEqual({
    data: { verdict: expect.objectContaining({ feature: 'checkout' }) },
    isKept: true,
  });
});

test('it keeps a collected value in a file of mode 0600 until down removes it', async () => {
  const ctx = await setupTest();
  const up = await ctx.run('local', ['up']);

  const runID = up.envelope.instance ?? '';

  await ctx.run('local', ['doctor']);
  await ctx.run('local', ['action', 'learn'], { text: 'planted-session-value' });

  const info = await ctx.statSecretsFile(runID);
  const before = await ctx.readSecretsFile(runID);

  await ctx.run('local', ['down']);

  const after = await ctx
    .statSecretsFile(runID)
    .catch((error: unknown) =>
      error instanceof Error && 'code' in error ? error.code : 'unknown',
    );

  expect({ mode: info.mode & 0o777, before, after }).toStrictEqual({
    mode: 0o600,
    before: '{"name":"notes.session","value":"planted-session-value"}\n',
    after: 'ENOENT',
  });
});

test('it never lets a collected value reach a later sink', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);
  await ctx.run('local', ['action', 'learn'], { text: 'planted-session-value' });
  await ctx.run('local', ['action', 'echo'], { text: 'planted-session-value' });

  const sinks = await ctx.readSinks();

  expect(sinks.includes('planted-session-value')).toBe(false);
});

test.each([
  { text: 'session 482913 ready', expected: 'session [redacted:notes.session] ready' },
  { text: 'order 9482913 placed', expected: 'order 9482913 placed' },
])('it scrubs a collected 6-digit value only as a whole token in $text', async (row) => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);
  await ctx.run('local', ['action', 'learn'], { text: '482913' });

  const result = await ctx.run('local', ['action', 'echo'], { text: row.text });

  expect(result.envelope.data).toStrictEqual({ text: row.expected });
});

test('it collects GITHUB_TOKEN from the environment and leaves SSH_AUTH_SOCK and SESSION_TIMEOUT', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.runWithEnv(
    {
      GITHUB_TOKEN: 'planted-github-token',
      SSH_AUTH_SOCK: '/run/planted-agent-socket',
      SESSION_TIMEOUT: '3600',
    },
    'local',
    ['action', 'echo'],
    { text: 'planted-github-token /run/planted-agent-socket 3600' },
  );

  expect(result.envelope.data).toStrictEqual({
    text: '[redacted:GITHUB_TOKEN] /run/planted-agent-socket 3600',
  });
});

test('it answers a declared secret of 7 characters with a usage error that never names the value', async () => {
  const ctx = await setupTest();
  const result = await ctx.runWithEnv({ SHOP_API_TOKEN: 'abcdefg' }, 'local', ['features']);

  expect({
    code: result.envelope.error?.code,
    exitCode: result.exitCode,
    leaked: JSON.stringify(result.envelope).includes('abcdefg'),
  }).toStrictEqual({ code: 'usage', exitCode: 2, leaked: false });
});

test('it keeps a declared secret out of the payloads of a command that runs without a run', async () => {
  const ctx = await setupTest();
  const kept = await ctx.run('local', ['echo-runless'], { text: 'planted-shop-token' });
  const flooded = await ctx.run('local', ['echo-runless-flood'], { text: 'planted-shop-token' });
  const sinks = await ctx.readSinks();

  expect({
    data: kept.envelope.data,
    truncated: flooded.envelope.truncated,
    leaked: sinks.includes('planted-shop-token'),
    kept: sinks.includes('[redacted:SHOP_API_TOKEN]'),
  }).toStrictEqual({
    data: { text: '[redacted:SHOP_API_TOKEN]' },
    truncated: true,
    leaked: false,
    kept: true,
  });
});

test('it keeps a declared secret out of the late-failure log', async () => {
  const ctx = await setupTest();
  const result = await ctx.run('local', ['echo-late'], { text: 'planted-shop-token' });

  await result.late;

  const sinks = await ctx.readSinks();

  expect({
    code: result.envelope.error?.code,
    leaked: sinks.includes('planted-shop-token'),
    kept: sinks.includes('The cleanup lost [redacted:SHOP_API_TOKEN].'),
  }).toStrictEqual({ code: 'timeout', leaked: false, kept: true });
});

test('it keeps a declared secret out of the stack that an internal error writes to the run log', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['up']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['action', 'echo-crash'], { text: 'planted-shop-token' });
  const sinks = await ctx.readSinks();

  expect({
    code: result.envelope.error?.code,
    leaked: sinks.includes('planted-shop-token'),
    kept: sinks.includes('cannot read [redacted:SHOP_API_TOKEN]'),
  }).toStrictEqual({ code: 'internal', leaked: false, kept: true });
});

test('it scrubs the uploader token from a command that runs before any upload, whatever its variable is named', async () => {
  const wringer = createShopWringer();

  const uploading = {
    ...wringer,
    hooks: {
      upload: createHostUploader(
        { urlEnv: 'FILE_HOST_URL', tokenEnv: 'FILE_ACCESS' },
        { env: { FILE_ACCESS: 'planted-upload-token' }, fetch },
      ),
    },
  };

  const shop = await createTestSession({ wringer: uploading });

  const result = await shop.dispatch(
    uploading,
    ['echo-runless'],
    { text: 'the token is planted-upload-token' },
    { ...shop.session, target: 'local' },
  );

  const evidence = await readFile(
    join(shop.repo.root, result.envelope.evidence[0]?.path ?? ''),
    'utf8',
  );

  expect({ data: result.envelope.data, evidence }).toStrictEqual({
    data: { text: 'the token is [redacted:FILE_ACCESS]' },
    evidence: 'the token is [redacted:FILE_ACCESS]',
  });
});

test('it passes a command whose data matches --expect-data', async () => {
  const ctx = await setupTest();

  const result = await ctx.runWithChecks(
    ['echo-runless'],
    { text: 'teapot' },
    { expectData: { value: { text: 'teapot' } } },
  );

  expect({ exitCode: result.exitCode, ok: result.envelope.ok }).toStrictEqual({
    exitCode: 0,
    ok: true,
  });
});

test('it fails a command whose data differs from --expect-data, and keeps its data', async () => {
  const ctx = await setupTest();

  const result = await ctx.runWithChecks(
    ['echo-runless'],
    { text: 'teapot' },
    { expectData: { value: { text: 'kettle' } } },
  );

  expect({
    exitCode: result.exitCode,
    error: result.envelope.error,
    data: result.envelope.data,
  }).toStrictEqual({
    exitCode: 1,
    error: {
      code: 'check-failed',
      message: 'The data does not match --expect-data: text: expected "kettle", got "teapot".',
      hint: "Read the envelope's data for the actual values.",
    },
    data: { text: 'teapot' },
  });
});

test('it leaves the failure of a command that failed on its own to the command', async () => {
  const ctx = await setupTest();
  const result = await ctx.runWithChecks(['reindex'], {}, { expectData: { value: {} } });

  expect(result.envelope.error?.code).toBe('internal');
});

test('it gives the value at the --get path of a command that passed', async () => {
  const ctx = await setupTest();
  const result = await ctx.runWithChecks(['echo-runless'], { text: 'teapot' }, { get: ['text'] });

  expect({ exitCode: result.exitCode, got: result.got }).toStrictEqual({
    exitCode: 0,
    got: { value: 'teapot' },
  });
});

test('it gives the value at the --get path of data over the cap', async () => {
  const ctx = await setupTest();

  const result = await ctx.runWithChecks(
    ['echo-runless-flood'],
    { text: 'teapot' },
    { get: ['text'] },
  );

  expect({
    truncated: result.envelope.truncated,
    endsWith: String(result.got?.value).slice(-6),
  }).toStrictEqual({ truncated: true, endsWith: 'teapot' });
});

test('it fails a command whose data holds no value at the --get path', async () => {
  const ctx = await setupTest();
  const result = await ctx.runWithChecks(['echo-runless'], { text: 'teapot' }, { get: ['title'] });

  expect({
    exitCode: result.exitCode,
    code: result.envelope.error?.code,
    got: result.got,
  }).toStrictEqual({ exitCode: 1, code: 'check-failed', got: null });
});

test('it gives no value for a command with no --get path', async () => {
  const ctx = await setupTest();
  const result = await ctx.run('local', ['echo-runless'], { text: 'teapot' });

  expect(result.got).toBeNull();
});

test('it keeps every part of a secret out of a mismatch that a long value cuts', async () => {
  const ctx = await setupTest();

  const token = 'synthetic-long-secret';

  const result = await ctx.runWithChecks(
    ['echo-runless'],
    { text: 'teapot' },
    { env: { GITHUB_TOKEN: token }, expectData: { value: { text: `${'x'.repeat(115)}${token}` } } },
  );

  expect(result.envelope.error?.message).not.toContain(`${'x'.repeat(115)}syn`);
});

test('it fails a --get path whose key the scrubber renames, and prints no value', async () => {
  const ctx = await setupTest();

  const result = await ctx.runWithChecks(
    ['echo-runless'],
    { text: 'teapot' },
    { env: { GITHUB_TOKEN: 'text' }, get: ['text'] },
  );

  expect({ exitCode: result.exitCode, got: result.got }).toStrictEqual({ exitCode: 1, got: null });
});
