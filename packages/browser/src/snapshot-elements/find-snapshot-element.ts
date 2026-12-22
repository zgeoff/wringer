import { parseSnapshotLine } from './parse-snapshot-line.ts';

export interface SnapshotElement {
  readonly role: string;
  readonly name: string;
}

// The ref is one of the bracketed attributes right after the role and name.
const elementKey =
  /^(?<role>[a-z]+)(?: "(?:[^"\\]|\\.)*")?(?: \[[^\]]*\])*? \[ref=(?<ref>[a-z0-9]+)\]/u;

// Reads the role and accessible name of `ref` out of a snapshot that Playwright's `ai` mode
// printed, such as `- button "Place order" [ref=e5]`. A ref the snapshot lacks returns null.
export function findSnapshotElement(snapshot: string, ref: string): SnapshotElement | null {
  for (const line of snapshot.split('\n')) {
    const item = parseSnapshotLine(line);
    const groups = elementKey.exec(item.key)?.groups;

    if (groups?.['ref'] === ref) {
      return { role: groups['role'] ?? '', name: item.name };
    }
  }

  return null;
}
