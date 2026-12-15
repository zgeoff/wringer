import type { Warning } from '../envelope/envelope.ts';
import type { DeployedCommit } from './read-deployed-commit.ts';

export interface RevisionFacts {
  readonly targetName: string;
  readonly deployed: DeployedCommit;

  // The commit `attach` stored for the run, or null when it read none.
  readonly runRevision: string | null;

  // The worktree's HEAD commit.
  readonly head: string;
}

const shortLength = 7;

// The `revision-differs` warnings of an attach target that declares a revision: the read failed,
// the deployment changed since `attach`, or the deployment runs another commit than the worktree's
// HEAD. Nothing compares files.
export function pickRevisionWarnings(facts: RevisionFacts): readonly Warning[] {
  const restart = `Run \`detach --target ${facts.targetName}\` and \`attach --target ${facts.targetName}\`, then check again.`;

  if (!facts.deployed.ok) {
    return [
      { code: 'revision-differs', message: facts.deployed.message, hint: facts.deployed.hint },
    ];
  }

  const commit = facts.deployed.commit;
  const short = commit.slice(0, shortLength);

  const sinceAttach: readonly Warning[] =
    facts.runRevision === commit
      ? []
      : [
          {
            code: 'revision-differs',
            message:
              facts.runRevision === null
                ? `The deployment runs commit ${short}, and \`attach\` read no revision for this run.`
                : `The deployment changed during the check: it ran commit ${facts.runRevision.slice(0, shortLength)} at \`attach\`, and runs ${short} now.`,
            hint: restart,
          },
        ];

  const fromHead: readonly Warning[] =
    commit === facts.head
      ? []
      : [
          {
            code: 'revision-differs',
            message: `The deployment runs commit ${short}, and the worktree is at ${facts.head.slice(0, shortLength)}.`,
            hint: `Deploy the worktree's commit, or check out the deployed one. ${restart}`,
          },
        ];

  return [...sinceAttach, ...fromHead];
}
