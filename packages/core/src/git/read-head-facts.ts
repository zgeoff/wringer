import type { GitHost } from './git-host.ts';

export interface HeadFacts {
  // The full id of the HEAD commit.
  readonly commit: string;

  // Null on a detached HEAD.
  readonly branch: string | null;
}

// The commit and the branch the worktree is on. A git that fails rejects with `environment`.
export async function readHeadFacts(
  host: Pick<GitHost, 'runGit'>,
  root: string,
): Promise<HeadFacts> {
  const commit = await host.runGit({ cwd: root, args: ['rev-parse', '--verify', 'HEAD^{commit}'] });
  const branch = await host.runGit({ cwd: root, args: ['branch', '--show-current'] });

  const name = branch.stdout.replace(/\n$/u, '');

  return { commit: commit.stdout.trim(), branch: name === '' ? null : name };
}
