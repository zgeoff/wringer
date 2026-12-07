import type { Warning } from '../envelope/envelope.ts';
import type { RunView } from '../state/build-run-view.ts';
import type { BuiltinContext } from '../types.ts';
import { pickRevisionWarnings } from './pick-revision-warnings.ts';
import { readDeployedCommit } from './read-deployed-commit.ts';
import { readLaunchTree } from './read-launch-tree.ts';

export interface AppWarnings {
  readonly warnings: readonly Warning[];

  // The commit an attach target's `revision` read; null without one, or when the read failed.
  readonly deployedRevision: string | null;
}

// What `doctor` and `done` check about the code the app runs. On a launch target, the worktree's
// tree against the tree the app started from. On an attach target that declares a revision, the
// deployed commit against the run's and the worktree's HEAD.
export async function readAppWarnings(
  ctx: BuiltinContext,
  run: RunView,
  head: string,
): Promise<AppWarnings> {
  const target = ctx.target;

  if (target.mode === 'launch') {
    const tree = await readLaunchTree(ctx, target, run.runID);

    return {
      warnings:
        tree === run.tree
          ? []
          : [
              {
                code: 'stale-app',
                message:
                  'The worktree changed since the app started, so the app runs code from before the last edit.',
                hint: `Run \`up --restart --target ${ctx.targetName}\`, then check again.`,
              },
            ],
      deployedRevision: null,
    };
  }

  if (target.revision === undefined) {
    return { warnings: [], deployedRevision: null };
  }

  const deployed = await readDeployedCommit(ctx, target, run);

  return {
    warnings: pickRevisionWarnings({
      targetName: ctx.targetName,
      deployed,
      runRevision: run.revision,
      head,
    }),
    deployedRevision: deployed.ok ? deployed.commit : null,
  };
}
