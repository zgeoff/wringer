import type { FileHandle } from 'node:fs/promises';
import { isErrorCode } from '@wringer/core';
import type { OpenFile } from '../types.ts';
import { pickFileRead } from './pick-file-read.ts';

// Where a reader left a file: the byte offset, and the device and inode of the file it read, or
// null before it read one.
export interface FilePosition {
  readonly offset: number;
  readonly identity: string | null;
}

interface FileChunk {
  // Where `bytes` starts: the offset, or 0 once the file shrank below it or was replaced.
  readonly start: number;
  readonly identity: string | null;
  readonly bytes: Uint8Array;
}

export interface FileReader {
  // Up to `limitBytes` from `from`. A file that does not exist yet reads as empty, as `tail -F`
  // treats it.
  readonly read: (from: FilePosition, limitBytes: number) => Promise<FileChunk>;
  readonly close: () => Promise<void>;
}

// Keeps the file open between reads, so a log rotated by rename is read to its end before the reader
// moves on to the new file at the path. What a writer adds to the old file after that is not read.
export function createFileReader(path: string, openFile: OpenFile): FileReader {
  let current: FileHandle | null = null;

  return {
    read: async (from, limitBytes) => {
      current ??= await openExisting(path, openFile);

      if (current === null) {
        return { start: from.offset, identity: from.identity, bytes: new Uint8Array() };
      }

      const chunk = await readChunk(current, from, limitBytes);

      if (chunk.bytes.length > 0) {
        return chunk;
      }

      const latest = await openExisting(path, openFile);

      if (latest === null) {
        return chunk;
      }

      let unused = latest;

      try {
        if ((await readIdentity(latest)) === chunk.identity) {
          return chunk;
        }

        // The old file may have grown between the read that found its end and the rename.
        const rest = await readChunk(current, from, limitBytes);

        if (rest.bytes.length > 0) {
          return rest;
        }

        unused = current;
        current = latest;
      } finally {
        await unused.close();
      }

      return readChunk(current, from, limitBytes);
    },
    close: async () => {
      await current?.close();

      current = null;
    },
  };
}

async function openExisting(path: string, openFile: OpenFile): Promise<FileHandle | null> {
  try {
    return await openFile(path);
  } catch (error) {
    if (isErrorCode(error, 'ENOENT')) {
      return null;
    }

    throw error;
  }
}

async function readChunk(
  handle: FileHandle,
  from: FilePosition,
  limitBytes: number,
): Promise<FileChunk> {
  const stats = await handle.stat();

  const identity = `${stats.dev}:${stats.ino}`;
  const plan = pickFileRead({ size: stats.size, identity }, from, limitBytes);

  const bytes = new Uint8Array(plan.length);

  // A file truncated after the stat yields fewer bytes than the buffer holds.
  const read = await handle.read(bytes, 0, bytes.length, plan.start);

  return { start: plan.start, identity, bytes: bytes.subarray(0, read.bytesRead) };
}

async function readIdentity(handle: FileHandle): Promise<string> {
  const stats = await handle.stat();

  return `${stats.dev}:${stats.ino}`;
}
