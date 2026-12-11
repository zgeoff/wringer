import { resolve } from 'node:path';
import { readWorktreeTree } from '../git/read-worktree-tree.ts';
import { buildRunPaths } from '../state/build-state-paths.ts';
import type { AnyDrivers, BuiltinContext, LaunchTarget } from '../types.ts';

// The tree of the repo that holds the launch's working directory, less the state folder and the
// verify skill. `up` stores it once, and `doctor` and `done` read it again to see whether the app
// runs older code.
export async function readLaunchTree(
  ctx: BuiltinContext,
  target: LaunchTarget<AnyDrivers>,
  runID: string,
): Promise<string> {
  const plan = target.launch({ runDirectory: buildRunPaths(ctx.stateDir, runID).directory });

  return readWorktreeTree(ctx.session.repoHost, {
    cwd: resolve(ctx.session.root, plan.cwd ?? '.'),
    exclude: [ctx.stateDir, ...(await readSkillPaths(ctx))],
  });
}

// The skill folder, and the folder it links to when it is a link, such as `.claude/skills` to
// `.agents/skills`: an edit lands in the real folder.
async function readSkillPaths(ctx: BuiltinContext): Promise<readonly string[]> {
  if (ctx.wringer.skillFolder === undefined) {
    return [];
  }

  const path = resolve(ctx.session.root, ctx.wringer.skillFolder);

  const facts = await ctx.session.repoHost.inspectFile(path);

  return facts === null || facts.realPath === path ? [path] : [path, facts.realPath];
}
