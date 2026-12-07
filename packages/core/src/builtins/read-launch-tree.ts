import { resolve } from 'node:path';
import { readWorktreeTree } from '../git/read-worktree-tree.ts';
import { buildRunPaths } from '../state/build-state-paths.ts';
import type { AnyDrivers, BuiltinContext, LaunchTarget } from '../types.ts';

// The tree of the repo that holds the launch's working directory, less the state folder. `up`
// stores it once, and `doctor` and `done` read it again to see whether the app runs older code.
export function readLaunchTree(
  ctx: BuiltinContext,
  target: LaunchTarget<AnyDrivers>,
  runID: string,
): Promise<string> {
  const plan = target.launch({ runDirectory: buildRunPaths(ctx.stateDir, runID).directory });

  return readWorktreeTree(ctx.session.repoHost, {
    cwd: resolve(ctx.session.root, plan.cwd ?? '.'),
    exclude: [ctx.stateDir],
  });
}
