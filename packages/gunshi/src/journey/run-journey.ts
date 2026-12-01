import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  WringerError,
  buildFeatureFile,
  buildRunPaths,
  dataCapBytes,
  journeyIDVariable,
  journeyNoDriveVariable,
  journeyTargetVariable,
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
import { readCallPayloads } from './read-call-payloads.ts';
import { renderJourneyScript } from './render-journey-script.ts';
import { runJourneyScript } from './run-journey-script.ts';
import type { JourneyResult } from './types.ts';

// The time the runner keeps after it stops the script, to read the log and take the last snapshot:
// a quarter of the budget, and at most `reserveCapMs`, so a short budget still runs the script.
const reserveCapMs = 15_000;

// The scrub that dispatch runs on the result can lengthen a value, so the result keeps clear of
// the data cap.
const resultMarginBytes = 1024;

// Runs the journey of a feature file as one bash script, and reads what it did from the run's log.
// What bash wrote reaches a file only once the run's secrets are scrubbed from it.
export async function runJourney(
  feature: string,
  ctx: BuiltinContext,
  skillFolder: string,
): Promise<JourneyResult> {
  const run = getRun(ctx.run);

  const source = await readJourneySource(ctx, skillFolder, feature);

  const journeyID = `journey-${randomBytes(6).toString('hex')}`;
  const folder = join(buildRunPaths(ctx.stateDir, run.runID).directory, 'journeys', journeyID);

  const files = {
    script: join(folder, 'script.sh'),
    trace: join(folder, 'trace.log'),
    stop: join(folder, 'stop.txt'),
    stdout: join(folder, 'stdout.log'),
    stderr: join(folder, 'stderr.log'),
  };

  await mkdir(folder, { recursive: true });
  await writeFile(files.script, renderJourneyScript(source.script, files));

  const budgetMs = ctx.deadlineAt - ctx.now().getTime();
  const reserveMs = Math.min(reserveCapMs, Math.max(0, Math.floor(budgetMs / 4)));
  let progress: StepProgress = { ended: 0, line: null, exit: null };

  // Each numbered step writes one event as it ends.
  const emitSteps = (next: StepProgress): void => {
    const ended = pickEndedSteps(source.script.steps, next);

    for (const step of ended) {
      ctx.emit('journey-step', step);
    }

    progress = { ...next, ended: progress.ended + ended.length };
  };

  const exit = await runJourneyScript({
    scriptPath: files.script,
    cwd: ctx.session.root,
    env: {
      ...ctx.session.env,
      [journeyIDVariable]: journeyID,
      [journeyTargetVariable]: ctx.targetName,
    },
    stopAtMs: ctx.deadlineAt - reserveMs,
    drainUntilMs: ctx.deadlineAt - Math.ceil(reserveMs / 2),
    nowMs: () => ctx.now().getTime(),
    onTraceLine: (line) => {
      emitSteps({ ...progress, line });
    },
  });

  const trace = ctx.secrets.scrubText(exit.trace);
  const stderr = ctx.secrets.scrubText(exit.stderr);

  await Promise.all([
    writeFile(files.trace, trace),
    writeFile(files.stdout, ctx.secrets.scrubText(exit.stdout)),
    writeFile(files.stderr, stderr),
  ]);

  const events = await ctx.state.readRunEvents(run.runID);

  const calls = await readCallPayloads(collectJourneyCalls(events, journeyID), (path) =>
    readFile(join(ctx.session.root, path), 'utf8'),
  );

  const passed = !exit.timedOut && exit.exitCode === 0;

  const stop = passed
    ? null
    : buildJourneyStop({
        script: source.script,
        reason: exit.timedOut ? 'timeout' : 'command',
        exitCode: exit.exitCode,
        trapped: await readOptionalText(files.stop),
        trace: parseJourneyTrace(trace),
        calls,
        stderr,
        scriptPath: files.script,
      });

  emitSteps({ ...progress, exit: { stopLine: stop?.line ?? null } });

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
    scrubValue: ctx.secrets.scrubValue,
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

const finalSnapshotMinMs = 3000;

// After a stop on a browser call, one snapshot shows the page as the failure left it. It runs as
// the journey's calls do, under an ID of its own, so it never counts among the journey's commands,
// and it counts as no drive.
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
        [journeyNoDriveVariable]: snapshotID,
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
