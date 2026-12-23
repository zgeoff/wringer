import { join } from 'node:path';
import { WringerError } from '../wringer-error.ts';
import { findEnvValue } from './find-env-value.ts';
import { runProcess } from './run-process.ts';
import type { ProcessResult } from './run-process.ts';

const systemAccount = '*S-1-5-18';
const administrators = '*S-1-5-32-544';

// Windows ignores file modes, so the access list of the folder keeps other accounts out of the
// files under it. It leaves only this account, SYSTEM and administrators, and holds for the files
// that are there already.
export async function updateFolderAccess(path: string, signal: AbortSignal): Promise<void> {
  const account = await runSystemTool(['whoami.exe'], signal);

  const grants = [account.stdout.trim(), systemAccount, administrators].flatMap((name) => [
    '/grant:r',
    `${name}:(OI)(CI)F`,
  ]);

  // The reset drops each entry the folder has of its own, which the second call would keep.
  await runSystemTool(['icacls.exe', path, '/reset'], signal);
  await runSystemTool(['icacls.exe', path, '/inheritance:r', ...grants], signal);
}

async function runSystemTool(
  argv: readonly [string, ...string[]],
  signal: AbortSignal,
): Promise<ProcessResult> {
  const [name, ...args] = argv;
  const systemRoot = findEnvValue(process.env, 'SystemRoot') ?? String.raw`C:\Windows`;

  const result = await runProcess({ argv: [join(systemRoot, 'System32', name), ...args], signal });

  if (result.exitCode !== 0) {
    throw new WringerError('environment', {
      message: `Wringer could not keep other accounts out of its state folder: ${name} exited with code ${result.exitCode}. ${result.stderr.trim()}`,
      hint: 'Keep the worktree on a local NTFS or ReFS drive.',
    });
  }

  return result;
}
