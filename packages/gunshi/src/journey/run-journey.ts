import { randomBytes } from 'node:crypto';
import { mkdir, open, readFile, writeFile } from 'node:fs/promises';
import { constants } from 'node:os';
import { join } from 'node:path';
import {
  WringerError,
  buildFeatureFile,
  buildRunPaths,
  dataCapBytes,
  journeyIDVariable,
  journeyNoDriveVariable,
  journeyTargetVariable,
  killProcessGroup,
} from '@wringer/core';
import type { BuiltinContext, Envelope, RunView } from '@wringer/core';
import { parseSkillMetadata } from '../lint-command/parse-skill-metadata.ts';
import { buildJourneyResult } from './build-journey-result.ts';
import { buildJourneyScript } from './build-journey-script.ts';
import type { JourneyScript } from './build-journey-script.ts';
import { buildJourneyStop } from './build-journey-stop.ts';
import { collectJourneyCalls } from './collect-journey-calls.ts';
import type { JourneyCall } from './collect-journey-calls.ts';
import { parseJourneyTrace } from './parse-journey-trace.ts';
import { pickEndedSteps } from './pick-ended-steps.ts';
import type { StepProgress } from './pick-ended-steps.ts';
import { renderJourneyScript } from './render-journey-script.ts';
import type { JourneyFiles } from './render-journey-script.ts';
import type { JourneyResult, JourneyStop } from './types.ts';

// The time the runner keeps after it stops the script, to read the log and take the last snapshot.
const reserveCapMs = 15_000;

// The scrub that dispatch runs on the result can lengthen a value, so the result keeps clear of
// the data cap.
const resultMarginBytes = 1024;

// Runs the journey of a feature file as one bash script, and reads what it did from the run's log.
export async function runJourney(
  feature: string,
  ctx: BuiltinContext,
  skillFolder: string,
): Promise<JourneyResult> {
  const run = getRun(ctx.run);

  const source = await readJourneySource(ctx, skillFolder, feature);

  const journeyID = `journey-${randomBytes(6).toString('hex')}`;
  const folder = join(buildRunPaths(ctx.stateDir, run.runID).directory, 'journeys', journeyID);

  const files: JourneyFiles & { readonly script: string; readonly output: string } = {
    script: join(folder, 'script.sh'),
    trace: join(folder, 'trace.log'),
    stop: join(folder, 'stop.txt'),
    output: join(folder, 'output.log'),
  };

  await mkdir(folder, { recursive: true });
  await writeFile(files.script, renderJourneyScript(source.script, files));

  const budgetMs = ctx.deadlineAt - ctx.now().getTime();
  const reserveMs = Math.min(reserveCapMs, Math.floor(budgetMs / 4));

  const exit = await runScript(ctx, {
    files,
    env: {
      ...ctx.session.env,
      [journeyIDVariable]: journeyID,
      [journeyTargetVariable]: ctx.targetName,
    },
    stopAtMs: ctx.deadlineAt - reserveMs,
    script: source.script,
  });

  const events = await ctx.state.readRunEvents(run.runID);

  const calls = collectJourneyCalls(events, journeyID);
  const stop = exit.passed ? null : await readStop(files, source.script, exit, calls);

  const finalSnapshot =
    stop === null ? null : await runFinalSnapshot(ctx, source, calls, journeyID);

  return buildJourneyResult({
    feature,
    target: ctx.targetName,
    calls,
    stop,
    endState: source.script.endState,
    finalSnapshot,
    capBytes: dataCapBytes - resultMarginBytes,
  });
}

function getRun(run: RunView | undefined): RunView {
  if (run === undefined) {
    throw new WringerError('not-running', { message: 'The target has no running run.' });
  }

  return run;
}

interface JourneySource {
  readonly script: JourneyScript;
  readonly cliWords: readonly string[];
}

async function readJourneySource(
  ctx: BuiltinContext,
  skillFolder: string,
  feature: string,
): Promise<JourneySource> {
  if (!ctx.wringer.features.some((definition) => definition.name === feature)) {
    throw new WringerError('usage', {
      message: `The feature map has no feature named ${feature}.`,
      hint: 'Run `features` to list them.',
    });
  }

  const skillPath = join(skillFolder, 'SKILL.md');
  const featurePath = join(skillFolder, buildFeatureFile(feature));

  const skillText = await readOptionalText(join(ctx.session.root, skillPath));
  const featureText = await readOptionalText(join(ctx.session.root, featurePath));

  const metadata = skillText === null ? null : parseSkillMetadata(skillText);

  if (metadata?.ok !== true) {
    throw new WringerError('usage', {
      message: `The verify skill at ${skillPath} gives no \`metadata.wringer-command\`.`,
      hint: 'Run `lint`, and fix what it reports.',
    });
  }

  if (featureText === null) {
    throw new WringerError('usage', {
      message: `The verify skill has no ${featurePath}.`,
      hint: 'Write the feature file with a Journey and an End state, then run `lint`.',
    });
  }

  return { script: buildJourneyScript(featureText), cliWords: metadata.cliWords };
}

async function readOptionalText(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8');
  } catch {
    return null;
  }
}

interface ScriptRequest {
  readonly files: JourneyFiles & { readonly script: string; readonly output: string };
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly stopAtMs: number;
  readonly script: JourneyScript;
}

interface ScriptExit {
  readonly passed: boolean;
  readonly reason: JourneyStop['reason'];
  readonly exitCode: number;
}

const pollIntervalMs = 250;
const signalNumbers: Readonly<Record<string, number>> = constants.signals;

// Runs the script in a process group of its own, so a timeout stops each command it started, and
// writes one event per numbered step as the step ends.
async function runScript(ctx: BuiltinContext, request: ScriptRequest): Promise<ScriptExit> {
  const output = await open(request.files.output, 'a');

  const child = Bun.spawn(['bash', request.files.script], {
    cwd: ctx.session.root,
    env: { ...request.env },
    stdin: 'ignore',
    stdout: output.fd,
    stderr: output.fd,
    detached: true,
  });

  let progress: StepProgress = { ended: 0, line: null, exit: null };
  let timedOut = false;

  const emitSteps = (next: StepProgress): void => {
    const ended = pickEndedSteps(request.script.steps, next);

    for (const step of ended) {
      ctx.emit('journey-step', step);
    }

    progress = { ...next, ended: progress.ended + ended.length };
  };

  while (child.exitCode === null && child.signalCode === null) {
    if (ctx.now().getTime() >= request.stopAtMs) {
      timedOut = true;

      killProcessGroup(child.pid);
      break;
    }

    await Promise.race([child.exited, ctx.wait(pollIntervalMs)]);

    const traceText = await readTraceText(request.files.trace);

    const trace = parseJourneyTrace(traceText);

    emitSteps({ ...progress, line: trace.at(-1)?.line ?? null });
  }

  await child.exited;

  const exitCode = child.exitCode ?? 128 + (signalNumbers[child.signalCode ?? 'SIGKILL'] ?? 9);

  // A command the script left running in the background would outlive the journey.
  killProcessGroup(child.pid);

  await output.close();

  const passed = !timedOut && exitCode === 0;
  const stopLine = passed ? null : await readStopLine(request, timedOut);

  emitSteps({ ...progress, exit: { stopLine } });

  return { passed, reason: timedOut ? 'timeout' : 'command', exitCode };
}

async function readTraceText(path: string): Promise<string> {
  const text = await readOptionalText(path);

  return text ?? '';
}

async function readStopLine(request: ScriptRequest, timedOut: boolean): Promise<number> {
  const stop = await readStop(
    request.files,
    request.script,
    { passed: false, reason: timedOut ? 'timeout' : 'command', exitCode: 1 },
    [],
  );

  return stop.line;
}

async function readStop(
  files: JourneyFiles & { readonly output: string },
  script: JourneyScript,
  exit: ScriptExit,
  calls: readonly JourneyCall[],
): Promise<JourneyStop> {
  const [trapped, traceText, output] = await Promise.all([
    readOptionalText(files.stop),
    readTraceText(files.trace),
    readTraceText(files.output),
  ]);

  return buildJourneyStop({
    script,
    reason: exit.reason,
    exitCode: exit.exitCode,
    trapped,
    trace: parseJourneyTrace(traceText),
    calls,
    output,
  });
}

const finalSnapshotMinMs = 3000;

// After a stop on a browser call, one snapshot shows the page as the failure left it. It runs as
// the journey's calls do, under an ID of its own, so it never counts among the journey's commands.
async function runFinalSnapshot(
  ctx: BuiltinContext,
  source: JourneySource,
  calls: readonly JourneyCall[],
  journeyID: string,
): Promise<Envelope | null> {
  const timeLeftMs = ctx.deadlineAt - ctx.now().getTime() - 1000;
  const last = calls.at(-1)?.envelope.command ?? '';

  if (
    !last.startsWith('browser.') ||
    !ctx.wringer.commands.has('browser snapshot') ||
    timeLeftMs < finalSnapshotMinMs
  ) {
    return null;
  }

  const snapshotID = `${journeyID}-final`;

  const child = Bun.spawn(
    [...source.cliWords, 'browser', 'snapshot', `--timeout-ms=${timeLeftMs}`],
    {
      cwd: ctx.session.root,
      env: {
        ...ctx.session.env,
        [journeyIDVariable]: snapshotID,
        [journeyNoDriveVariable]: '1',
        [journeyTargetVariable]: ctx.targetName,
      },
      stdin: 'ignore',
      stdout: 'ignore',
      stderr: 'ignore',
    },
  );

  await child.exited;

  const events = await ctx.state.readRunEvents(getRun(ctx.run).runID);

  return collectJourneyCalls(events, snapshotID).at(-1)?.envelope ?? null;
}
