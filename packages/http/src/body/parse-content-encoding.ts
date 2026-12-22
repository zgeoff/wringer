import type { BodyEncoding } from './types.ts';

const encodings: ReadonlyMap<string, BodyEncoding> = new Map([
  ['br', 'br'],
  ['deflate', 'deflate'],
  ['gzip', 'gzip'],
  ['x-gzip', 'gzip'],
  ['zstd', 'zstd'],
]);

// The encodings to undo, in the order the server applied them. None when the header names one that
// is not known, because `fetch` hands such a body back as it came.
export function parseContentEncoding(header: string | null): readonly BodyEncoding[] {
  const names = (header ?? '')
    .split(',')
    .map((name) => name.trim().toLowerCase())
    .filter((name) => name !== '' && name !== 'identity');

  const known = names.flatMap((name) => encodings.get(name) ?? []);

  return known.length === names.length ? known : [];
}
