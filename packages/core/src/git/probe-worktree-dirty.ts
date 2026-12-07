import { isAbsolute, relative } from 'node:path';
import type { GitHost } from './git-host.ts';

export interface DirtyRequest {
  readonly root: string;

  // Absolute paths whose changes never count, such as the state folder.
  readonly exclude: readonly string[];
}

// True when the worktree holds a change no commit holds: a staged or unstaged edit, or an untracked
// file that git doesn't ignore. `--no-optional-locks` keeps status from writing the repo's index.
export async function probeWorktreeDirty(
  host: Pick<GitHost, 'runGitBytes'>,
  request: DirtyRequest,
): Promise<boolean> {
  const excluded = request.exclude
    .map((path) => relative(request.root, path))
    .filter((path) => path !== '' && !path.startsWith('..') && !isAbsolute(path));

  const status = await host.runGitBytes({
    cwd: request.root,
    args: [
      '--no-optional-locks',
      'status',
      '--porcelain',
      '-z',
      '--untracked-files=normal',
      '--',
      ':(top)',
      ...excluded.map((path) => `:(top,exclude)${path}`),
    ],
  });

  return status.byteLength > 0;
}
