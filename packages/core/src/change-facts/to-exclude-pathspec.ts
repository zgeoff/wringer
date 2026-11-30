import { posix } from 'node:path';

// git matches an exclude pathspec as written, so `./state//` would keep every file of the state
// folder that the state writer, which joins the path, puts at `state/`.
export function toExcludePathspec(path: string): string {
  return `:(top,exclude)${posix.normalize(path).replace(/\/+$/u, '')}`;
}
