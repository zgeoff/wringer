import { isRecord } from '@zgeoff/std';
import { WringerError } from '../wringer-error.ts';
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
  const commit = await readHeadCommit(host, root);
  const branch = await host.runGit({ cwd: root, args: ['branch', '--show-current'] });

  const name = branch.stdout.replace(/\n$/u, '');

  return { commit, branch: name === '' ? null : name };
}

async function readHeadCommit(host: Pick<GitHost, 'runGit'>, root: string): Promise<string> {
  try {
    const commit = await host.runGit({
      cwd: root,
      args: ['rev-parse', '--verify', '--quiet', 'HEAD^{commit}'],
    });

    return commit.stdout.trim();
  } catch (error) {
    if (isMissingCommit(error)) {
      throw new WringerError('environment', {
        message: 'HEAD names no commit, as in a repo that has none yet.',
        hint: 'Make a first commit, then run the command again.',
      });
    }

    throw error;
  }
}

// With `--quiet`, git exits with 1 for a name that resolves to nothing, and with 128 for any other
// failure, such as a folder outside a repo.
function isMissingCommit(error: unknown): boolean {
  return error instanceof WringerError && isRecord(error.data) && error.data['exitCode'] === 1;
}
