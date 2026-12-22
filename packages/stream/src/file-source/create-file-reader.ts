import type { Stats } from 'node:fs';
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
  let next: FileHandle | null = null;

  const read = async (from: FilePosition, limitBytes: number): Promise<FileChunk> => {
    current ??= await openExisting(path, openFile);

    if (current === null) {
      return { start: from.offset, identity: from.identity, bytes: new Uint8Array() };
    }

    const chunk = await readChunk(current, from, limitBytes);

    if (chunk.bytes.length > 0) {
      return chunk;
    }

    if (next === null) {
      next = await openReplacement(path, chunk.identity, openFile);

      if (next === null) {
        return chunk;
      }

      // The old file may have grown between the read that found its end and the rename.
      const rest = await readChunk(current, from, limitBytes);

      if (rest.bytes.length > 0) {
        return rest;
      }
    }

    const finished = current;

    current = next;
    next = null;

    await finished.close();

    // The new file may be empty, and itself replaced by now.
    return read(from, limitBytes);
  };

  return {
    read,
    close: async () => {
      await Promise.all([current?.close(), next?.close()]);

      current = null;
      next = null;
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

  const identity = toIdentity(stats);
  const plan = pickFileRead({ size: stats.size, identity }, from, limitBytes);

  const bytes = new Uint8Array(plan.length);

  // A file truncated after the stat yields fewer bytes than the buffer holds.
  const read = await handle.read(bytes, 0, bytes.length, plan.start);

  return { start: plan.start, identity, bytes: bytes.subarray(0, read.bytesRead) };
}

function toIdentity(stats: Stats): string {
  return `${stats.dev}:${stats.ino}`;
}

// The file at the path, or null when it is the one with this identity or there is none.
async function openReplacement(
  path: string,
  identity: string | null,
  openFile: OpenFile,
): Promise<FileHandle | null> {
  const latest = await openExisting(path, openFile);

  if (latest === null) {
    return null;
  }

  let replacement: FileHandle | null = null;

  try {
    const stats = await latest.stat();

    if (toIdentity(stats) !== identity) {
      replacement = latest;
    }
  } finally {
    if (replacement === null) {
      await latest.close();
    }
  }

  return replacement;
}
