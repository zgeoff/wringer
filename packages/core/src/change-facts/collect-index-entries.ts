import { makeGlobMatch } from './make-glob-match.ts';

export interface IndexEntry {
  readonly path: string;

  // The `mode object stage<TAB>path` line that `ls-files --stage -z` printed, as bytes.
  readonly bytes: Buffer;
}

export interface IndexEntryFilter {
  readonly ignore: readonly string[];

  // Root-relative folders or files, such as the state folder.
  readonly exclude: readonly string[];
}

const tab = 0x09;

// Reads the bytes of `git ls-files --stage -z`, and leaves out each path an ignore glob matches or
// an excluded path holds: the index keeps an ignored path at its merge-base content, so that
// content moves with the base.
export function collectIndexEntries(
  stagedEntries: Uint8Array,
  filter: IndexEntryFilter,
): readonly IndexEntry[] {
  const isIgnored = makeGlobMatch(filter.ignore);
  const excluded = filter.exclude.map((path) => path.replace(/\/+$/u, ''));

  return splitEntries(Buffer.from(stagedEntries)).flatMap((bytes) => {
    const path = bytes.subarray(bytes.indexOf(tab) + 1).toString('utf8');
    const isExcluded = excluded.some((folder) => path === folder || path.startsWith(`${folder}/`));

    return isExcluded || isIgnored(path) ? [] : [{ path, bytes }];
  });
}

function splitEntries(stagedEntries: Buffer): readonly Buffer[] {
  const entries: Buffer[] = [];
  let start = 0;

  while (start < stagedEntries.length) {
    const end = stagedEntries.indexOf(0, start);
    const stop = end === -1 ? stagedEntries.length : end;

    if (stop > start) {
      entries.push(stagedEntries.subarray(start, stop));
    }

    start = stop + 1;
  }

  return entries;
}
