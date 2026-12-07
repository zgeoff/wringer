import { join } from 'node:path';
import { WringerError, buildBuiltinCommand } from '@wringer/core';
import type { BuiltinContext, RegisteredCommand } from '@wringer/core';
import { z } from 'zod';
import { collectLintFiles } from './collect-lint-files.ts';
import { readTemplateHash } from './read-template-hash.ts';
import {
  lintFailureSchema,
  lintWarningSchema,
  resolveLintFindings,
} from './resolve-lint-findings.ts';

const lintArgsSchema = z.strictObject({});

type LintArgs = z.infer<typeof lintArgsSchema>;

const lintDataSchema = z.strictObject({
  skill: z.string(),
  failures: z.array(lintFailureSchema),

  // A warning never fails `lint`: it names a place where a feature file reads like a test script.
  warnings: z.array(lintWarningSchema),
});

type LintData = z.infer<typeof lintDataSchema>;

// `lint` needs no run, so CI can call it on a fresh checkout.
export function buildLintCommand(skillFolder: string): RegisteredCommand {
  return buildBuiltinCommand<LintArgs, LintData>({
    path: ['lint'],
    summary: 'Check the registry and the verify skill against each other, with no running app',
    args: lintArgsSchema,
    data: lintDataSchema,
    effect: 'read',
    needsRun: false,
    needsDoctor: false,
    run: (_args, ctx) => runLint(ctx, skillFolder),
  });
}

async function runLint(ctx: BuiltinContext, skillFolder: string): Promise<LintData> {
  const root = ctx.session.root;

  const [listed, deleted] = await Promise.all([
    ctx.session.repoHost.runGit({
      cwd: root,
      args: ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    }),
    ctx.session.repoHost.runGit({ cwd: root, args: ['ls-files', '-z', '--deleted'] }),
  ]);

  const lintFiles = collectLintFiles({
    listed: listed.stdout,
    deleted: deleted.stdout,
    skillFolder,
  });

  const skillFiles = await Promise.all(
    lintFiles.skillMarkdown.map(async (path) => ({
      path,
      text: await ctx.session.repoHost.readText(join(root, path)),
    })),
  );

  const skillPath = `${lintFiles.skillFolder}/SKILL.md`;

  const found = await resolveLintFindings({
    wringer: ctx.wringer,
    skillPath,
    skillFiles,
    templateHash: await readTemplateHash(),
  });

  const data = { skill: skillPath, failures: [...found.failures], warnings: [...found.warnings] };
  const error = buildLintError(data);

  if (error !== null) {
    throw error;
  }

  return data;
}

function buildLintError(data: LintData): WringerError | null {
  if (data.failures.length === 0) {
    return null;
  }

  const listedFailures = data.failures.map((failure) => `${failure.where}: ${failure.problem}`);

  return new WringerError('check-failed', {
    message: `${data.failures.length} lint failure(s). ${listedFailures.join(' ')}`,
    hint: 'Fix each failure in the registry or the verify skill, then run `lint` again.',
    data,
  });
}
