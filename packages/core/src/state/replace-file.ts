import { rename } from 'node:fs/promises';
import { isErrorCode } from '../is-error-code.ts';

export interface ReplaceFileHost {
  readonly rename: (from: string, to: string) => Promise<void>;
  readonly platform: NodeJS.Platform;
}

const nodeHost: ReplaceFileHost = { rename, platform: process.platform };
const retryLimitMs = 2000;
const retryMs = 10;

// Moves a file over another. Windows refuses the move while any process has the target open, such as
// a command that reads the run's state, so there it tries again until the reader is done.
export async function replaceFile(from: string, to: string, host = nodeHost): Promise<void> {
  const deadlineMs = performance.now() + retryLimitMs;

  for (;;) {
    try {
      await host.rename(from, to);

      return;
    } catch (error) {
      const canRetry = host.platform === 'win32' && isOpenFileError(error);

      if (!canRetry || performance.now() >= deadlineMs) {
        throw error;
      }
    }

    await Bun.sleep(retryMs);
  }
}

function isOpenFileError(error: unknown): boolean {
  return ['EPERM', 'EACCES', 'EBUSY'].some((code) => isErrorCode(error, code));
}
