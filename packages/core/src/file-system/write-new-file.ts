import { utimes, writeFile } from 'node:fs/promises';
import { isErrorCode } from '../is-error-code.ts';
import type { NewFileOptions } from './types.ts';

// Creates the file with the bytes, and returns false, writing nothing, when the path exists.
export async function writeNewFile(
  path: string,
  bytes: Uint8Array,
  options: NewFileOptions = {},
): Promise<boolean> {
  try {
    await writeFile(path, bytes, { flag: 'wx' });
  } catch (error) {
    if (isErrorCode(error, 'EEXIST')) {
      return false;
    }

    throw error;
  }

  if (options.modifiedAtMs !== undefined) {
    const modifiedAt = new Date(options.modifiedAtMs);

    await utimes(path, modifiedAt, modifiedAt);
  }

  return true;
}
