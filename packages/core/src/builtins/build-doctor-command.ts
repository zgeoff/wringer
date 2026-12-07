import { z } from 'zod';
import { writeLateFailure } from '../dispatch/write-late-failure.ts';
import type { Warning } from '../envelope/envelope.ts';
import { readHeadFacts } from '../git/read-head-facts.ts';
import { buildBuiltinCommand } from '../registry/build-builtin-command.ts';
import type { RunView } from '../state/build-run-view.ts';
import { checkResultSchema } from '../state/run-event.ts';
import type { CheckResult } from '../state/run-event.ts';
import { toWringerError } from '../to-wringer-error.ts';
import type { BuiltinContext, Drive, RegisteredCommand } from '../types.ts';
import { WringerError } from '../wringer-error.ts';
import { pickDoctorOutcome } from './pick-doctor-outcome.ts';
import { readAppWarnings } from './read-app-warnings.ts';

const doctorDataSchema = z.strictObject({
  passed: z.boolean(),
  results: z.array(checkResultSchema),
});

// The doctor runs each check on a read-only view of the target, so a check can only read. Its
// result lands in the log of the run it read, so a late result never passes a newer run. A warning
// about the code the app runs never changes whether it passed.
export function buildDoctorCommand(): RegisteredCommand {
  return buildBuiltinCommand({
    path: ['doctor'],
    summary: 'Check the run is healthy; a drive command warns until it passes',
    args: z.strictObject({}),
    data: doctorDataSchema,
    effect: 'read',
    needsRun: true,
    needsDoctor: false,
    run: async (_args, ctx) => {
      const results: CheckResult[] = [];

      for (const check of collectChecks(ctx, ctx.openDrive('read-only'))) {
        const result = await runCheck(ctx, check);

        results.push(result);
        ctx.emit('check', result);
      }

      const outcome = pickDoctorOutcome(results, ctx.now().toISOString());
      const run = ctx.run;
      const runID = run?.runID ?? '';
      const warnings = run === undefined ? [] : await readWarnings(ctx, run);

      await ctx.state.appendEvent(runID, outcome.event);
      await ctx.state.writeManifest(runID);

      for (const warning of warnings) {
        ctx.warn(warning);
      }

      if (outcome.failure !== null) {
        throw outcome.failure;
      }

      return outcome.data;
    },
  });
}

interface PlannedCheck {
  readonly name: string;
  readonly targets: readonly string[] | undefined;
  readonly timeoutMs: number;
  readonly run: (drive: Drive) => Promise<void>;
}

// Each check runs in a drive of its own, whose clients and execs stop at the check's deadline.
function collectChecks(ctx: BuiltinContext, drive: Drive): readonly PlannedCheck[] {
  const driverChecks = [...drive.drivers].flatMap(([driverName, opened]) =>
    opened.checks.map((check) => ({
      name: `${driverName}.${check.name}`,
      targets: undefined,
      timeoutMs: check.timeoutMs,
      run: (checkDrive: Drive) => runDriverCheck(ctx, checkDrive, driverName, check.name),
    })),
  );

  const repoChecks = ctx.wringer.checks.map((check) => ({
    name: check.name,
    targets: check.targets,
    timeoutMs: check.timeoutMs,
    run: (checkDrive: Drive) => check.run(checkDrive.ctx),
  }));

  return [...driverChecks, ...repoChecks];
}

function runDriverCheck(
  ctx: BuiltinContext,
  drive: Drive,
  driverName: string,
  checkName: string,
): Promise<void> {
  const check = drive.drivers.get(driverName)?.checks.find((each) => each.name === checkName);

  if (check === undefined) {
    return Promise.reject(
      new WringerError('internal', {
        message: `The ${driverName} driver lost its check ${checkName}.`,
      }),
    );
  }

  return check.run(ctx.feature, ctx.emit);
}

async function runCheck(ctx: BuiltinContext, check: PlannedCheck): Promise<CheckResult> {
  if (check.targets !== undefined && !check.targets.includes(ctx.targetName)) {
    return {
      name: check.name,
      status: 'skipped',
      durationMs: 0,
      code: null,
      message: `${check.name} runs only on ${check.targets.join(', ')}.`,
    };
  }

  const started = performance.now();
  const deadline = AbortSignal.any([ctx.signal, AbortSignal.timeout(check.timeoutMs)]);
  const deadlineAt = Math.min(ctx.deadlineAt, ctx.now().getTime() + check.timeoutMs);
  const timedOut = Promise.withResolvers<never>();

  // An abort listener added to a signal that already fired never runs, so the check would run on.
  if (deadline.aborted) {
    return {
      name: check.name,
      status: 'failed',
      durationMs: 0,
      code: 'timeout',
      message: `${check.name} did not start: the doctor's deadline had passed.`,
    };
  }

  const onAbort = (): void => {
    timedOut.reject(
      new WringerError('timeout', { message: `${check.name} ran past ${check.timeoutMs} ms.` }),
    );
  };

  deadline.addEventListener('abort', onAbort, { once: true });

  // A check that throws before it returns its promise fails like one that rejects.
  const work = Promise.try(() =>
    check.run(ctx.openDrive('read-only', { signal: deadline, at: deadlineAt })),
  );

  try {
    await Promise.race([work, timedOut.promise]);

    return {
      name: check.name,
      status: 'passed',
      durationMs: Math.round(performance.now() - started),
      code: null,
      message: null,
    };
  } catch (error) {
    const failure = toWringerError(error);

    // The doctor answers at the check's timeout, while the check runs on in the run it read.
    if (deadline.aborted) {
      ctx.keepLate(
        writeLateFailure(work, {
          state: ctx.state,
          runID: ctx.run?.runID ?? '',
          command: `doctor ${check.name}`,
          answered: null,
          now: ctx.now,
        }),
      );
    }

    return {
      name: check.name,
      status: 'failed',
      durationMs: Math.round(performance.now() - started),
      code: failure.code,
      message: failure.message,
    };
  } finally {
    deadline.removeEventListener('abort', onAbort);
  }
}

// A read of git that fails rejects before the doctor records its result, so the run log never says
// the doctor passed when it answered with an error.
async function readWarnings(ctx: BuiltinContext, run: RunView): Promise<readonly Warning[]> {
  const head = await readHeadFacts(ctx.session.repoHost, ctx.session.root);
  const app = await readAppWarnings(ctx, run, head.commit);

  return app.warnings;
}
