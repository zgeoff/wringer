import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export interface LockHolder {
  // False when the process exited before it took the lock.
  readonly held: boolean;
  readonly kill: () => Promise<void>;
}

// Another process that takes the lock at `lockPath` and keeps it until `kill` ends the process.
export async function createLockHolder(lockPath: string): Promise<LockHolder> {
  await mkdir(dirname(lockPath), { recursive: true });

  const script = [
    "import { withFileLock } from '@zgeoff/std/with-file-lock';",
    `await withFileLock(${JSON.stringify(lockPath)}, async () => {`,
    "  console.log('held');",
    '  await Bun.sleep(60_000);',
    '});',
  ].join('\n');

  const holder = Bun.spawn([process.execPath, '-e', script], {
    cwd: join(import.meta.dir, '..', '..'),
    stdout: 'pipe',
  });

  const kill = async (): Promise<void> => {
    holder.kill('SIGKILL');

    await holder.exited;
  };

  // The caller gets `kill` only once this returns, so a failed read stops the process here.
  try {
    const first = await holder.stdout.getReader().read();

    return { held: !first.done, kill };
  } catch (error) {
    await kill();

    throw error;
  }
}
