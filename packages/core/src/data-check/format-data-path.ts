import type { DataPath } from './parse-data-path.ts';

const plainKeyPattern = /^[A-Za-z_][A-Za-z0-9_]*$/u;

// The path as `--get` writes it, such as `rows[1].private`. A key `--get` cannot name, such as
// `count(*)`, is written as a quoted index.
export function formatDataPath(path: DataPath): string {
  if (path.length === 0) {
    return 'data';
  }

  return path
    .map((part, index) => {
      if (typeof part === 'number') {
        return `[${part}]`;
      }

      if (!plainKeyPattern.test(part)) {
        return `[${JSON.stringify(part)}]`;
      }

      return index === 0 ? part : `.${part}`;
    })
    .join('');
}
