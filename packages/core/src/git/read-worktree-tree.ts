import { randomUUID } from 'node:crypto';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import type { EvidenceFiles } from '../file-system/types.ts';
import { buildSubmoduleAdds } from './build-submodule-adds.ts';
import type { GitHost } from './git-host.ts';
import { pickSubmoduleRefusal } from './pick-submodule-refusal.ts';

export type TreeHost = GitHost &
  Pick<EvidenceFiles, 'createDirectory' | 'inspectFile' | 'readBytes' | 'writeNewFile'>;

export interface TreeRequest {
  // A folder inside the repo whose tree is read.
  readonly cwd: string;

  // Absolute paths the tree leaves out, such as the state folder.
  readonly exclude: readonly string[];
}

// The tree a commit of the whole worktree would hold, untracked files that git doesn't ignore
// included. It stages into a copy of the repo's index, whose stat cache lets git hash only the
// changed files, and writes objects to a scratch folder, so the repo's own stay as they were.
export async function readWorktreeTree(host: TreeHost, request: TreeRequest): Promise<string> {
  const top = await host.runGit({ cwd: request.cwd, args: ['rev-parse', '--show-toplevel'] });

  // A folder name may end in a space, so only the line end git adds comes off.
  const root = resolve(request.cwd, top.stdout.replace(/\n$/u, ''));

  await readSubmoduleWork(host, root);

  const [scratch, index, objects] = await readGitPaths(host, root, [
    `wringer-tree-${randomUUID()}`,
    'index',
    'objects',
  ]);

  try {
    await host.createDirectory(join(scratch, 'objects'));

    // A repo with no index yet has staged nothing, and git builds the copy from empty.
    const indexFacts = await host.inspectFile(index);

    if (indexFacts !== null) {
      const bytes = await host.readBytes(index);

      // git rehashes a file that is no older than its index, as an edit may have followed in the
      // same instant. A copy with a later time would turn that check off.
      await host.writeNewFile(join(scratch, 'index'), bytes, {
        modifiedAtMs: indexFacts.modifiedAtMs,
      });
    }

    const env = {
      GIT_INDEX_FILE: join(scratch, 'index'),
      GIT_OBJECT_DIRECTORY: join(scratch, 'objects'),
      GIT_ALTERNATE_OBJECT_DIRECTORIES: toQuotedGitPath(objects),
    };

    const excluded = request.exclude
      .map((path) => relative(root, path))
      .filter(
        (path) => path !== '' && path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path),
      );

    // With sparse checkout on, git 2.37 and later clears the skip-worktree mark of each file on disk
    // as it reads the index, so an edit to a marked file counts and only an absent one stays out.
    await host.runGit({
      cwd: root,
      args: ['-c', 'core.sparseCheckout=true', 'add', '--all', '--', ':(top)'],
      env,
    });

    // git refuses an exclude pathspec that names an ignored path, so an excluded path leaves the
    // copy after the add instead, read as a literal path, so a `*` in a folder name matches only it.
    if (excluded.length > 0) {
      await host.runGit({
        cwd: root,
        args: [
          'rm',
          '--cached',
          '-r',
          '--quiet',
          '--ignore-unmatch',
          '--',
          ...excluded.map((path) => `:(top,literal)${path}`),
        ],
        env,
      });
    }

    const staged = await host.runGitBytes({ cwd: root, args: ['ls-files', '--stage', '-z'], env });

    for (const add of buildSubmoduleAdds({ root, env, stagedEntries: staged })) {
      await host.runGit(add);
    }

    const tree = await host.runGit({ cwd: root, args: ['write-tree'], env });

    return tree.stdout.trim();
  } finally {
    await host.removeDirectory(scratch);
  }
}

// `--no-optional-locks` keeps status from writing the repo's own index, and `-uno` skips the
// repo's untracked files, which `add --all` counts anyway.
async function readSubmoduleWork(host: TreeHost, root: string): Promise<void> {
  const status = await host.runGitBytes({
    cwd: root,
    args: [
      '--no-optional-locks',
      'status',
      '--porcelain=v2',
      '-z',
      '--ignore-submodules=none',
      '--untracked-files=no',
    ],
  });

  const refusal = pickSubmoduleRefusal(status);

  if (refusal !== null) {
    throw refusal;
  }
}

// git prints a path inside the git folder relative to the folder it runs in; each path leaves here
// absolute.
async function readGitPaths(
  host: TreeHost,
  root: string,
  names: readonly [string, string, string],
): Promise<readonly [string, string, string]> {
  const result = await host.runGit({
    cwd: root,
    args: ['rev-parse', ...names.flatMap((name) => ['--git-path', name])],
  });

  const [first = '', second = '', third = ''] = result.stdout.replace(/\n$/u, '').split('\n');

  return [resolve(root, first), resolve(root, second), resolve(root, third)];
}

// git splits the alternates list at `:`, unless an entry is quoted the way C quotes a string.
function toQuotedGitPath(path: string): string {
  return `"${path.replaceAll('\\', String.raw`\\`).replaceAll('"', String.raw`\"`)}"`;
}
