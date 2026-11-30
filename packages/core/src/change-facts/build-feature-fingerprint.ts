import { createHash } from 'node:crypto';
import type { IndexEntry } from './collect-index-entries.ts';
import { makeGlobMatch } from './make-glob-match.ts';

const nul = Buffer.from([0]);

// A patch ID alone survives a rebase onto a base that edits a feature file the branch leaves alone,
// though the journey ran the old file. Shared files stay out of the objects, so a base move in one
// leaves every verdict standing.
export function buildFeatureFingerprint(
  patchID: string,
  entries: readonly IndexEntry[],
  paths: readonly string[],
): string {
  const isOwned = makeGlobMatch(paths);
  const hash = createHash('sha1').update(patchID).update(nul);

  for (const entry of entries) {
    if (isOwned(entry.path)) {
      hash.update(entry.bytes).update(nul);
    }
  }

  return hash.digest('hex');
}
