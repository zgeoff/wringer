import { join, relative } from 'node:path';
import { z } from 'zod';
import { unassignedFeature } from '../dispatch/open-drive.ts';
import { findOwnValue } from '../find-own-value.ts';
import { buildBuiltinCommand } from '../registry/build-builtin-command.ts';
import { buildFeatureFile, renderFeaturesFile } from '../report/render-features-file.ts';
import { buildRunPaths } from '../state/build-state-paths.ts';
import type { BuiltinCommandSpec, RegisteredCommand } from '../types.ts';
import { WringerError } from '../wringer-error.ts';
import { buildUsePointers } from './build-use-pointers.ts';
import { resolveRunStatus } from './resolve-run-status.ts';

const statusDataSchema = z.strictObject({
  target: z.string(),
  mode: z.enum(['launch', 'attach']),
  access: z.enum(['read-write', 'read-only']),
  instance: z.string().nullable(),
  status: z.enum(['none', 'starting', 'running', 'crashed', 'ended']),
  doctor: z.enum(['none', 'passed', 'failed']),
  feature: z.string().nullable(),
  evidence: z.string().nullable(),
  endpoints: z.record(z.string(), z.string()),
  services: z.array(z.string()),
  cursors: z.record(z.string(), z.number()),
});

type StatusData = z.infer<typeof statusDataSchema>;

const useArgsSchema = z.strictObject({
  feature: z
    .string()
    .min(1)
    .optional()
    .describe('The feature whose verdict later commands count towards. `features` lists them'),
  target: z.string().min(1).optional().describe('The target that later commands run on'),
});

type UseArgs = z.infer<typeof useArgsSchema>;

const useDataSchema = z.strictObject({
  target: z.string().nullable(),
  feature: z.string().nullable(),
  cursors: z.record(z.string(), z.number()),
});

type UseData = z.infer<typeof useDataSchema>;

const featureEntrySchema = z.strictObject({
  name: z.string(),
  summary: z.string(),
  area: z.string(),
  file: z.string(),
});

const featuresArgsSchema = z.strictObject({
  markdown: z.boolean().default(false).describe("Add the table for the skill's features file"),
});

const featuresDataSchema = z.strictObject({
  features: z.array(featureEntrySchema),
  markdown: z.string().optional(),
});

type FeaturesData = z.infer<typeof featuresDataSchema>;

// `status`, `use` and `features` read and set the worktree's own state, never the target's, so they
// run without a run and on a read-only target. `status` asks a running run's supervisor whether it
// still answers.
export function buildStateCommands(): readonly RegisteredCommand[] {
  const status: BuiltinCommandSpec<Record<string, never>, StatusData> = {
    path: ['status'],
    summary:
      'Show the target, its run, the doctor state, the feature, the evidence folder and cursors',
    args: z.strictObject({}),
    data: statusDataSchema,
    effect: 'read',
    needsRun: false,
    needsDoctor: false,
    run: async (_args, ctx) => {
      const paths = ctx.run === undefined ? undefined : buildRunPaths(ctx.stateDir, ctx.run.runID);

      return {
        target: ctx.targetName,
        mode: ctx.target.mode,
        access: ctx.target.access,
        instance: ctx.run?.runID ?? null,
        status: ctx.run === undefined ? 'none' : await resolveRunStatus(ctx, ctx.run),
        doctor: ctx.run?.doctor ?? 'none',
        feature: ctx.feature,
        evidence:
          paths === undefined
            ? null
            : relative(ctx.session.root, join(paths.features, ctx.feature ?? unassignedFeature)),
        endpoints: ctx.run?.endpoints ?? {},
        services: [...(ctx.run?.services ?? [])],
        cursors: ctx.run === undefined ? {} : await ctx.state.readCursors(ctx.run.runID),
      };
    },
  };

  const use: BuiltinCommandSpec<UseArgs, UseData> = {
    path: ['use'],
    summary: 'Set the current feature or target for later commands',
    args: useArgsSchema,
    data: useDataSchema,
    effect: 'read',
    needsRun: false,
    needsDoctor: false,
    run: async (args, ctx) => {
      if (
        args.feature !== undefined &&
        !ctx.wringer.features.some((feature) => feature.name === args.feature)
      ) {
        throw new WringerError('usage', {
          message: `The feature map has no feature named ${args.feature}.`,
          hint: 'Run `features` to list them.',
        });
      }

      if (args.target !== undefined && !ctx.wringer.targets.has(args.target)) {
        throw new WringerError('usage', {
          message: `The repo has no target named ${args.target}.`,
        });
      }

      // The cursors belong to the target the pointers name after this command, which `--target`
      // may change.
      const before = await ctx.state.readPointers();

      const runID = findOwnValue(before.currentRun, args.target ?? ctx.targetName);
      const cursors = runID === undefined ? {} : await ctx.state.readCursors(runID);

      const pointers = await ctx.state.writePointers((current) =>
        buildUsePointers(current, {
          target: args.target,
          feature: args.feature,
          cursors,
          runID,
        }),
      );

      if (
        args.target !== undefined &&
        args.feature === undefined &&
        args.target !== ctx.targetName &&
        pointers.feature !== undefined
      ) {
        ctx.warn({
          code: 'feature-kept',
          message: `The current feature is still ${pointers.feature}, so later commands count towards its verdict.`,
          hint: 'Run `use --feature <feature>` with the feature you drive next.',
        });
      }

      return { target: pointers.target ?? null, feature: pointers.feature ?? null, cursors };
    },
  };

  const features: BuiltinCommandSpec<z.infer<typeof featuresArgsSchema>, FeaturesData> = {
    path: ['features'],
    summary:
      "List the repo's features, each with its summary, its area and its file in the skill folder",
    args: featuresArgsSchema,
    data: featuresDataSchema,
    effect: 'read',
    needsRun: false,
    needsDoctor: false,
    run: (args, ctx) => {
      const registered = ctx.wringer.features;

      const data = {
        features: registered.map((feature) => ({
          name: feature.name,
          summary: feature.summary,
          area: feature.area,
          file: buildFeatureFile(feature.name),
        })),
      };

      const printed = args.markdown ? { ...data, markdown: renderFeaturesFile(registered) } : data;

      return Promise.resolve(printed);
    },
  };

  return [buildBuiltinCommand(status), buildBuiltinCommand(use), buildBuiltinCommand(features)];
}
