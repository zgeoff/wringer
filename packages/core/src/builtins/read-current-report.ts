import { readHeadFacts } from '../git/read-head-facts.ts';
import type { BuiltinContext } from '../types.ts';
import { pickBranchVerdicts } from '../verdict/pick-branch-verdicts.ts';
import { readVerdicts } from '../verdict/read-verdicts.ts';
import type { Report, ReportEntry, Verdict } from '../verdict/report-schema.ts';

// The verdicts of the current branch, each with how far its commit is behind the worktree's HEAD.
export async function readCurrentReport(ctx: BuiltinContext): Promise<Report> {
  const head = await readHeadFacts(ctx.session.repoHost, ctx.session.root);
  const all = await readVerdicts(ctx.state, ctx.session.repoHost, ctx.session.root);

  const picked = pickBranchVerdicts(
    all,
    head.branch,
    ctx.wringer.features.map((feature) => feature.name),
  );

  const verdicts: ReportEntry[] = [];

  for (const verdict of picked) {
    const entry = await readEntry(ctx, verdict, head.commit);

    verdicts.push(entry);
  }

  return { branch: head.branch, head: head.commit, verdicts };
}

// A commit that is no ancestor of the head, or that the clone no longer holds, reads as rebased.
async function readEntry(
  ctx: BuiltinContext,
  verdict: Verdict,
  head: string,
): Promise<ReportEntry> {
  const repoHost = ctx.session.repoHost;
  const root = ctx.session.root;

  try {
    await repoHost.runGit({
      cwd: root,
      args: ['merge-base', '--is-ancestor', '--end-of-options', verdict.commit, head],
    });

    const count = await repoHost.runGit({
      cwd: root,
      args: ['rev-list', '--count', '--end-of-options', `${verdict.commit}..${head}`],
    });

    return { verdict, behind: Number(count.stdout.trim()), rebased: false };
  } catch {
    return { verdict, behind: null, rebased: true };
  }
}
