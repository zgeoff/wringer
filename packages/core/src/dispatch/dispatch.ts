import { join } from 'node:path';
import { match } from 'ts-pattern';
import { findExpectDataRefusal } from '../data-check/find-expect-data-refusal.ts';
import { pickDataCheckOutcome } from '../data-check/pick-data-check-outcome.ts';
import { buildEnvelope } from '../envelope/build-envelope.ts';
import { capData } from '../envelope/cap-data.ts';
import { envelopeVersion } from '../envelope/envelope-version.ts';
import type { Envelope, Evidence, Warning } from '../envelope/envelope.ts';
import { pickEnvelopeContext } from '../envelope/pick-envelope-context.ts';
import { pickEnvelopePayload } from '../envelope/pick-envelope-payload.ts';
import { pickEnvelopeRun } from '../envelope/pick-envelope-run.ts';
import { pickEnvelopeTarget } from '../envelope/pick-envelope-target.ts';
import { readEnvelopeCursors } from '../envelope/read-envelope-cursors.ts';
import { settleDispatchAnswer } from '../envelope/settle-dispatch-answer.ts';
import { settleEnvelope } from '../envelope/settle-envelope.ts';
import { writeEnvelopeLog } from '../envelope/write-envelope-log.ts';
import type { ExitCode } from '../error-codes.ts';
import { readHeadSHA } from '../git/read-head-sha.ts';
import type { Access } from '../host/host.ts';
import { defaultRefusalHint } from '../host/make-fence.ts';
import { pickAccessRefusal } from '../host/pick-access-refusal.ts';
import { raceDeadline } from '../race-deadline.ts';
import { createScrubbingState } from '../secrets/create-scrubbing-state.ts';
import { createSecretSet } from '../secrets/create-secret-set.ts';
import type { SecretSet } from '../secrets/create-secret-set.ts';
import { makeSecretCollector } from '../secrets/make-secret-collector.ts';
import { readSecretWriteFailure } from '../secrets/read-secret-write-failure.ts';
import { scrubEnvelope, scrubFailure } from '../secrets/scrub-envelope.ts';
import type { RunView } from '../state/build-run-view.ts';
import { buildRunPaths } from '../state/build-state-paths.ts';
import type { StatePort } from '../state/create-file-state.ts';
import type { RunID } from '../state/run-event.ts';
import { toWringerError } from '../to-wringer-error.ts';
import type {
  ArgsResult,
  BuiltinContext,
  Deadline,
  Drive,
  Effect,
  Emit,
  RegisteredCommand,
  Session,
  Wringer,
} from '../types.ts';
import { WringerError } from '../wringer-error.ts';
import { getDrive } from './get-drive.ts';
import { isDrivingCommand } from './is-driving-command.ts';
import { keepCancelledCall } from './keep-cancelled-call.ts';
import { openDrive, unassignedFeature } from './open-drive.ts';
import { openRunlessDrive } from './open-runless-drive.ts';
import { pickCommandPlan } from './pick-command-plan.ts';
import { pickCommandTimeoutMs } from './pick-command-timeout-ms.ts';
import { pickDoctorWarning } from './pick-doctor-warning.ts';
import type { DriveKind } from './pick-drive-kind.ts';
import { readBoundRun } from './read-bound-run.ts';
import { readCommandContext } from './read-command-context.ts';
import type { CommandContext } from './read-command-context.ts';
import { waitForCancelledCalls } from './wait-for-cancelled-calls.ts';
import { writeLateFailure } from './write-late-failure.ts';

export interface DispatchResult {
  readonly envelope: Envelope;
  readonly exitCode: ExitCode;

  // Settles once a command that timed out has finished its own work, with any failure of that work
  // in the run's log.
  readonly late: Promise<void>;

  // The value at the session's `get` path, when the command passed; null without a path.
  readonly got: { readonly value: unknown } | null;

  // The data of the envelope before the cap, scrubbed. Past the cap the envelope holds null in its
  // place, and a caller that prints part of the data, such as its warnings, reads it here.
  readonly data: unknown;
}

interface CommandOutcome {
  readonly data: unknown;
  readonly got: { readonly value: unknown } | null;
}

// What a command has done so far, filled in as it runs, so a command that fails or misses its
// deadline still reports the evidence it kept and the run and feature it drove.
interface DriveTrace {
  readonly evidence: (readonly Evidence[])[];

  // Each warning the command gave, which a failed command still reports.
  readonly warnings: Warning[];

  // True for a command that drives: its envelope counts towards a verdict's commands.
  drives: boolean;
  keepsStart: boolean;
  boundRun: RunID | null;
  readonly late: Promise<void>[];

  // Each service call to the run's supervisor that was still running at the deadline.
  readonly calls: Promise<unknown>[];

  // Each write of a collected secret to the run's secrets file, settled with its failure or null.
  readonly secretWrites: Promise<WringerError | null>[];

  // Set once the command's outcome is settled, so the work's later events never follow the answer.
  answered: boolean;
}

// Every command, built-in, driver, repo or action, ends here and yields exactly one envelope.
// Dispatch is the one place that catches: a thrown error of any kind becomes the envelope's error.
export async function dispatch(
  wringer: Wringer,
  path: readonly string[],
  rawArgs: unknown,
  session: Session,
): Promise<DispatchResult> {
  const startedMs = performance.now();
  const now = session.now ?? (() => new Date());
  const stateDir = join(session.root, wringer.stateDir);
  const secrets = createSecretSet();
  const state = createScrubbingState(session.state, secrets);

  const read = await readCommandContext(wringer, path, { state, session, secrets }).catch(
    (error: unknown) => toWringerError(error),
  );

  const before = read instanceof WringerError ? null : read;
  let outcome: CommandOutcome | null = null;
  let failure: WringerError | null = null;
  let pending: Promise<CommandOutcome> | null = null;

  const trace: DriveTrace = {
    evidence: [],
    warnings: [],
    drives: false,
    keepsStart: false,
    boundRun: null,
    late: [],
    calls: [],
    secretWrites: [],
    answered: false,
  };

  try {
    if (read instanceof WringerError) {
      throw read;
    }

    const context = read;
    const command = wringer.commands.get(path.join(' '));

    if (command === undefined) {
      throw new WringerError('usage', { message: `There is no command \`${path.join(' ')}\`.` });
    }

    const timeoutMs = pickCommandTimeoutMs(command, context.target, session.timeoutMs);
    const deadline = AbortSignal.timeout(timeoutMs);

    const work = runCommand({
      wringer,
      state,
      session,
      secrets,
      stateDir,
      command,
      rawArgs,
      context,
      now,
      deadline,
      deadlineAt: now().getTime() + timeoutMs,
      trace,
    });

    pending = work;

    outcome = await raceDeadline(work, deadline);

    pending = null;
  } catch (error) {
    failure = toWringerError(error);

    // Only a timeout leaves the work running; any other failure is the work's own, and it is over.
    if (failure.code !== 'timeout') {
      pending = null;
    }
  }

  // A timeout never reaches the caller while a cancelled call's work can still land, and a cancel
  // that failed answers in the timeout's place.
  if (failure?.code === 'timeout') {
    const cancelFailure = await waitForCancelledCalls(trace.calls);

    failure = cancelFailure ?? failure;
  }

  trace.answered = true;

  const after = await readCommandContext(wringer, path, { state, session, secrets }).catch(
    () => before,
  );

  const bound = await readBoundRun(state, trace.boundRun);

  const settled = pickEnvelopeContext(before, after, trace.keepsStart);
  const run = pickEnvelopeRun(before, settled, bound);
  const feature = settled?.feature ?? null;

  const picked = pickEnvelopePayload({
    data: outcome?.data,
    commandFailure: failure,
    cursors: run === undefined ? {} : await readEnvelopeCursors(state, run.runID),
  });

  // The data is scrubbed before the cap measures it, so the cap sees the text that would be kept.
  const payload = {
    ...picked,
    data: secrets.scrubValue(picked.data),
    failure: scrubFailure(picked.failure, secrets),
  };

  const keepsDataWhole = session.keepsDataWhole === true;

  const capped = keepsDataWhole
    ? { data: payload.data, evidence: [], truncatedPath: null, failure: null }
    : await capData(payload.data, {
        root: session.root,
        directory:
          run === undefined
            ? join(stateDir, 'payloads')
            : join(buildRunPaths(stateDir, run.runID).features, feature ?? unassignedFeature),
        now,
        files: session.repoHost,
        secrets,
      });

  const input = settleEnvelope({
    command: path.join('.'),
    target: pickEnvelopeTarget(settled, bound),
    instance: run?.runID ?? null,
    feature,
    sha: await readHeadSHA(session.repoHost, session.root),
    durationMs: performance.now() - startedMs,
    driveEvidence: trace.evidence.flat(),
    payload,
    capped,
    warnings: trace.warnings,
  });

  const envelope = scrubEnvelope(buildEnvelope(input), secrets);

  const commandLate =
    pending === null
      ? Promise.resolve()
      : writeLateFailure(pending, {
          state,
          runID: run?.runID ?? null,
          command: envelope.command,
          answered: failure,
          now,
        });

  const late = waitForLate([commandLate, ...trace.late]);
  const logged = keepsDataWhole ? { ...envelope, data: null } : envelope;

  const logFailure =
    run === undefined
      ? null
      : await writeEnvelopeLog(state, run, logged, {
          drive: trace.drives,
          failure: input.error,
          now,
        });

  const answer = settleDispatchAnswer(input, logFailure);
  const got = answer.envelope.ok ? (outcome?.got ?? null) : null;
  const data = logFailure === null ? secrets.scrubValue(payload.data) : null;

  return { ...answer, envelope: scrubEnvelope(answer.envelope, secrets), late, got, data };
}

interface CommandRequest {
  readonly wringer: Wringer;
  readonly state: StatePort;
  readonly session: Session;
  readonly secrets: SecretSet;
  readonly stateDir: string;
  readonly command: RegisteredCommand;
  readonly rawArgs: unknown;
  readonly context: CommandContext;
  readonly now: () => Date;
  readonly deadline: AbortSignal;
  readonly deadlineAt: number;
  readonly trace: DriveTrace;
}

// Reads the facts, leaves each decision to the pure planners, and carries out the plan.
async function runCommand(request: CommandRequest): Promise<CommandOutcome> {
  const info = request.command.info;
  const context = request.context;

  const expectDataRefusal = findExpectDataRefusal({
    expectDataArgs: info.expectDataArgs ?? [],
    rawArgs: request.rawArgs,
    hasExpectData: request.session.expectData !== undefined,
  });

  if (expectDataRefusal !== null) {
    throw expectDataRefusal;
  }

  const isBuiltin = request.command.kind === 'builtin';

  const plan = pickCommandPlan({
    path: info.path,
    allowedTargets: request.command.kind === 'repo' ? request.command.targets : undefined,
    needsRun: info.needsRun ?? !isBuiltin,
    isRepoCommand: request.command.kind === 'repo',
    run: context.run,
    targetName: context.targetName,
    mode: context.target.mode,
    deadlinePassed: request.deadline.aborted,
  });

  if (plan.kind === 'refuse') {
    throw plan.failure;
  }

  const hint = context.target.refusalHint ?? defaultRefusalHint;
  const drive = openCommandDrive(request, plan.driveKind, hint);
  const prepared = prepareCommand(request, drive, hint);

  const accessRefusal = pickAccessRefusal({
    path: info.path,
    targetName: context.targetName,
    access: context.target.access,
    effect: prepared.effect,
    touchesTarget: info.touchesTarget ?? true,
    hint,
  });

  if (accessRefusal !== null) {
    throw accessRefusal;
  }

  // A drive's evidence list grows as the command runs; the trace holds the same list, one per drive.
  if (drive !== undefined) {
    request.trace.evidence.push(drive.evidence);
  }

  request.trace.drives = isDrivingCommand(request.command);

  // A command that drives without a run of its own, such as `guide`, reports the run and feature
  // it started under, as a drive does.
  request.trace.keepsStart = plan.driveKind === 'run' || request.trace.drives;

  const doctorWarning =
    (info.needsDoctor ?? !isBuiltin) && context.run !== undefined
      ? pickDoctorWarning(context.run.doctor, context.targetName)
      : null;

  if (doctorWarning !== null) {
    request.trace.warnings.push(doctorWarning);
  }

  // A secret a driver collected reaches the run's secrets file before the command ends, on a failure
  // too, so a write that failed fails the command.
  const [ran] = await Promise.allSettled([prepared.run()]);
  const writeFailure = await readSecretWriteFailure(request.trace.secretWrites);

  if (writeFailure !== null) {
    throw writeFailure;
  }

  if (ran.status === 'rejected') {
    throw ran.reason;
  }

  const data = ran.value;
  const output = info.data.safeParse(data);

  if (!output.success) {
    throw new WringerError('internal', {
      message: `\`${info.path.join(' ')}\` returned data that does not match its schema: ${output.error.message}`,
      data: { stack: output.error.stack ?? output.error.message },
    });
  }

  const checked = pickDataCheckOutcome(output.data, request.session, request.secrets);

  if (checked.failure !== null) {
    throw checked.failure;
  }

  return { data: output.data, got: checked.got };
}

function openCommandDrive(
  request: CommandRequest,
  kind: DriveKind,
  hint: string,
): Drive | undefined {
  const run = request.context.run;
  const access = request.context.target.access;

  if (kind === 'run' && run !== undefined) {
    return openRunDrive(request, { run, access, hint });
  }

  if (kind === 'runless') {
    return openRunlessDrive({
      wringer: request.wringer,
      root: request.session.root,
      stateDir: request.stateDir,
      targetName: request.context.targetName,
      target: request.context.target,
      access,
      hint,
      feature: request.context.feature,
      signal: request.deadline,
      now: request.now,
      emit: makeEmit(request),
      files: request.session.repoHost,
      secrets: request.secrets,
    });
  }

  return undefined;
}

interface RunDriveOptions {
  readonly run: RunView;
  readonly access: Access;
  readonly hint: string;
  readonly deadline?: Deadline | undefined;
}

function openRunDrive(request: CommandRequest, options: RunDriveOptions): Drive {
  return openDrive({
    wringer: request.wringer,
    root: request.session.root,
    stateDir: request.stateDir,
    targetName: request.context.targetName,
    target: request.context.target,
    access: options.access,
    hint: options.hint,
    run: options.run,
    feature: request.context.feature,
    cursors: request.context.cursors,
    signal: options.deadline?.signal ?? request.deadline,
    deadlineAt: options.deadline?.at ?? request.deadlineAt,
    now: request.now,
    emit: makeEmit(request),
    files: request.session.repoHost,
    secrets: request.secrets,
    collectSecret: makeSecretCollector({
      secrets: request.secrets,
      state: request.state,
      runID: options.run.runID,
      writes: request.trace.secretWrites,
    }),
    callSupervisor: (call) => {
      const calling = request.session.supervisor.call(call);

      keepCancelledCall(request.trace.calls, calling, request.deadline);

      return calling;
    },
  });
}

// Every stream event passes through the set before it reaches stdout.
function makeEmit(request: CommandRequest): Emit {
  return (event, data) => {
    if (request.trace.answered) {
      return;
    }

    const scrubbed = request.secrets.scrubValue({ wringer: envelopeVersion, event, data });

    request.session.output.writeLine(JSON.stringify(scrubbed));
  };
}

interface ReadyCommand {
  readonly effect: Effect;
  readonly run: () => Promise<unknown>;
}

function prepareCommand(
  request: CommandRequest,
  drive: Drive | undefined,
  hint: string,
): ReadyCommand {
  return match(request.command)
    .returnType<ReadyCommand>()
    .with({ kind: 'builtin' }, (builtin) => {
      const prepared = getPrepared(builtin.prepare(request.rawArgs));

      return {
        effect: prepared.effect,
        run: () => prepared.run(buildBuiltinContext(request, hint)),
      };
    })
    .with({ kind: 'repo' }, (repo) => {
      const prepared = getPrepared(repo.prepare(request.rawArgs));

      return { effect: prepared.effect, run: () => prepared.run(getDrive(drive).ctx) };
    })
    .with({ kind: 'driver' }, (driverCommand) => {
      const opened = getDrive(drive).drivers.get(driverCommand.driver);

      if (opened === undefined) {
        throw new WringerError('usage', {
          message: `Target ${request.context.targetName} gives the ${driverCommand.driver} driver no config.`,
        });
      }

      const prepared = getPrepared(
        opened.prepare(driverCommand.info.path.join(' '), request.rawArgs),
      );

      return {
        effect: prepared.effect,
        run: () =>
          prepared.run(
            request.context.feature,
            makeEmit(request),
            request.session.expectData ?? null,
          ),
      };
    })
    .exhaustive();
}

function getPrepared<Prepared>(result: ArgsResult<Prepared>): Prepared {
  if (!result.ok) {
    throw new WringerError('usage', { message: result.message });
  }

  return result.prepared;
}

function buildBuiltinContext(request: CommandRequest, hint: string): BuiltinContext {
  return {
    wringer: request.wringer,
    state: request.state,
    session: request.session,
    stateDir: request.stateDir,
    targetName: request.context.targetName,
    target: request.context.target,
    run: request.context.run,
    feature: request.context.feature,
    signal: request.deadline,
    deadlineAt: request.deadlineAt,
    now: request.now,
    wait: request.session.wait ?? ((delayMs) => Bun.sleep(delayMs)),
    secrets: request.secrets,
    emit: makeEmit(request),
    openDrive: (access, deadline, run) => {
      const drive = openRunDrive(request, {
        run: run ?? getRunningRun(request.context.run),
        access,
        hint,
        deadline,
      });

      request.trace.evidence.push(drive.evidence);

      return drive;
    },
    bindRun: (runID) => {
      request.trace.boundRun = runID;
    },
    keepLate: (work) => {
      request.trace.late.push(work);
    },
    warn: (warning) => {
      request.trace.warnings.push(warning);
    },
  };
}

function getRunningRun(run: RunView | undefined): RunView {
  if (run === undefined) {
    throw new WringerError('not-running', { message: 'The target has no running run.' });
  }

  return run;
}

async function waitForLate(works: readonly Promise<void>[]): Promise<void> {
  await Promise.all(works);
}
