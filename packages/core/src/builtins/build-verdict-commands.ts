import invariant from 'tiny-invariant';
import { z } from 'zod';
import { pickDoctorWarning } from '../dispatch/pick-doctor-warning.ts';
import type { Warning } from '../envelope/envelope.ts';
import { probeWorktreeDirty } from '../git/probe-worktree-dirty.ts';
import { readHeadFacts } from '../git/read-head-facts.ts';
import { buildBuiltinCommand } from '../registry/build-builtin-command.ts';
import { readReportDocument } from '../report-document/read-report-document.ts';
import { noCuts } from '../report-plan/report-plan.ts';
import { renderReport } from '../report/render-report.ts';
import type { RunView } from '../state/build-run-view.ts';
import type { BuiltinCommandSpec, BuiltinContext, RegisteredCommand } from '../types.ts';
import { collectCoveredCommands } from '../verdict/collect-covered-commands.ts';
import { doneCommand, doneDataSchema, readDoneVerdict } from '../verdict/read-verdicts.ts';
import { maxClaimLength, nameSchema, reportSchema } from '../verdict/report-schema.ts';
import type { Verdict } from '../verdict/report-schema.ts';
import { WringerError } from '../wringer-error.ts';
import { buildPublishCommand } from './build-publish-command.ts';
import { readAppWarnings } from './read-app-warnings.ts';
import { readCurrentReport } from './read-current-report.ts';

const claimLimit = `${maxClaimLength.toLocaleString('en-US')} characters or fewer`;

// A refusal says how to get past it: the limit, and where the detail goes instead.
const claimSchema = z
  .string()
  .min(1)
  .max(maxClaimLength, {
    error: `Keep it to ${claimLimit}, and leave the detail to the evidence.`,
  });

const doneArgsSchema = z
  .strictObject({
    feature: nameSchema.optional(),
    checked: claimSchema
      .optional()
      .describe(`What you did, and what you then saw, in ${claimLimit}`),
    notReached: claimSchema
      .optional()
      .describe(`What you could not check, and why, in ${claimLimit}`),
  })
  .refine((args) => args.checked !== undefined || args.notReached !== undefined, {
    message: 'Pass `--checked`, `--not-reached` or both.',
  });

type DoneArgs = z.infer<typeof doneArgsSchema>;

type DoneData = z.infer<typeof doneDataSchema>;

const reportDataSchema = z.strictObject({ report: reportSchema, markdown: z.string() });

type ReportData = z.infer<typeof reportDataSchema>;

// `done` records the agent's claim about one feature as a verdict, `report` lists the verdicts of
// the current branch, and `publish` writes that report into the PR.
export function buildVerdictCommands(): readonly RegisteredCommand[] {
  const done: BuiltinCommandSpec<DoneArgs, DoneData> = {
    path: [doneCommand],
    summary:
      'Record what you checked of a feature, and what you could not reach, as its verdict: --checked, --not-reached or both',
    args: doneArgsSchema,
    data: doneDataSchema,
    effect: 'read',
    needsRun: true,
    needsDoctor: false,
    run: (args, ctx) => recordVerdict(args, ctx),
  };

  const report: BuiltinCommandSpec<Record<string, never>, ReportData> = {
    path: ['report'],
    summary:
      "List the verdicts of the current branch: JSON, or with --human the PR's Markdown with local evidence",
    args: z.strictObject({}),
    data: reportDataSchema,
    effect: 'read',
    needsRun: false,
    needsDoctor: false,
    run: async (_args, ctx) => {
      const built = await readCurrentReport(ctx);

      const document = await readReportDocument(
        {
          wringer: ctx.wringer,
          state: ctx.state,
          files: ctx.session.repoHost,
          root: ctx.session.root,
          stateDir: ctx.stateDir,
          secrets: ctx.secrets,
        },
        built,
        { isUploadAllowed: false, linkHosts: [] },
      );

      return { report: built, markdown: renderReport(document, noCuts, ctx.secrets) };
    },
  };

  return [buildBuiltinCommand(done), buildBuiltinCommand(report), buildPublishCommand()];
}

async function recordVerdict(args: DoneArgs, ctx: BuiltinContext): Promise<DoneData> {
  const feature = args.feature ?? ctx.feature;

  if (feature === null) {
    throw new WringerError('usage', {
      message: 'No feature is set.',
      hint: 'Pass `--feature <name>`, or run `use --feature <name>` first.',
    });
  }

  if (!ctx.wringer.features.some((definition) => definition.name === feature)) {
    throw new WringerError('usage', {
      message: `\`${feature}\` is not a feature of the registry.`,
      hint: 'Pass the name of a feature the registry lists.',
    });
  }

  const run = ctx.run;

  invariant(run !== undefined, '`done` runs only on a target with a running run.');

  const head = await readHeadFacts(ctx.session.repoHost, ctx.session.root);

  const dirty = await probeWorktreeDirty(ctx.session.repoHost, {
    root: ctx.session.root,
    exclude: [ctx.stateDir],
  });

  const covered = await readCoveredSpan(ctx, run, feature);
  const app = await readAppWarnings(ctx, run, head.commit);

  const doctorWarning = pickDoctorWarning(run.doctor, ctx.targetName);

  const warnings = [
    ...(doctorWarning === null ? [] : [doctorWarning]),
    ...app.warnings,
    ...(covered.commands.length === 0 ? [buildNothingDrivenWarning(feature)] : []),
  ].map((warning): Warning => ({
    code: warning.code,
    message: ctx.secrets.scrubText(warning.message),
    hint: ctx.secrets.scrubText(warning.hint),
  }));

  for (const warning of warnings) {
    ctx.warn(warning);
  }

  const verdict: Verdict = {
    feature,
    checked: args.checked === undefined ? null : ctx.secrets.scrubText(args.checked),
    notReached: args.notReached === undefined ? null : ctx.secrets.scrubText(args.notReached),
    commit: head.commit,
    dirty,
    branch: head.branch,
    deployedRevision: app.deployedRevision,
    covers: covered.covers,
    run: run.runID,
    at: ctx.now().toISOString(),
    target: { name: ctx.targetName, evidence: ctx.target.evidence ?? 'local' },
    evidence: covered.commands.flatMap((envelope) => envelope.evidence),
    warnings: [...warnings],
  };

  return { verdict };
}

interface CoveredSpanRead {
  readonly covers: Verdict['covers'];
  readonly commands: ReturnType<typeof collectCoveredCommands>;
}

// The span of the run's log a verdict covers: from the line after the feature's last `done`, or
// from the first line, to the last line the log holds now.
async function readCoveredSpan(
  ctx: BuiltinContext,
  run: RunView,
  feature: string,
): Promise<CoveredSpanRead> {
  const log = await ctx.state.readRunLog(run.runID);

  let from = 1;

  for (const entry of log.entries) {
    const verdict = await readDoneVerdict(ctx.session.repoHost, entry.event, ctx.session.root);

    if (verdict?.feature === feature) {
      from = entry.line + 1;
    }
  }

  const covers = { from, to: log.entries.at(-1)?.line ?? 0 };

  return { covers, commands: collectCoveredCommands(log.entries, { feature, ...covers }) };
}

function buildNothingDrivenWarning(feature: string): Warning {
  return {
    code: 'nothing-driven',
    message: `No command drove the app for ${feature} before \`done\`.`,
    hint: `Drive the feature with \`--feature ${feature}\`, then run \`done\` again.`,
  };
}
