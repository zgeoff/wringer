import { formatDataPath } from './format-data-path.ts';
import { isDataRecord } from './is-data-record.ts';
import type { DataPath } from './parse-data-path.ts';

// An object matches when each of its keys matches the same key of the actual object, which may hold
// more keys. An array matches an array of the same length, element by element. Any other value
// matches an equal value of the same JSON type. Scrub before the cut, or a cut secret slips by.
export function collectDataMismatches(
  expected: unknown,
  actual: unknown,
  scrubText: (text: string) => string,
): string[] {
  return collectMismatchesAt({ expected, actual, path: [], scrubText });
}

interface MismatchSearch {
  readonly expected: unknown;
  readonly actual: unknown;
  readonly path: DataPath;
  readonly scrubText: (text: string) => string;
}

function collectMismatchesAt(search: MismatchSearch): string[] {
  const expected = search.expected;
  const actual = search.actual;
  const path = search.path;

  if (Array.isArray(expected)) {
    if (!Array.isArray(actual)) {
      return [formatMismatch(search)];
    }

    if (actual.length !== expected.length) {
      return [`${formatPath(search)}: expected ${expected.length} items, got ${actual.length}`];
    }

    return expected.flatMap((item: unknown, index) =>
      collectMismatchesAt({
        ...search,
        expected: item,
        actual: actual[index],
        path: [...path, index],
      }),
    );
  }

  if (isDataRecord(expected)) {
    if (!isDataRecord(actual)) {
      return [formatMismatch(search)];
    }

    return Object.entries(expected).flatMap(([key, value]) => {
      const actualValue = Object.hasOwn(actual, key) ? actual[key] : undefined;

      return collectMismatchesAt({
        ...search,
        expected: value,
        actual: actualValue,
        path: [...path, key],
      });
    });
  }

  return expected === actual ? [] : [formatMismatch(search)];
}

function formatMismatch(search: MismatchSearch): string {
  const expected = formatValue(search.expected, search.scrubText);
  const actual = formatValue(search.actual, search.scrubText);

  return `${formatPath(search)}: expected ${expected}, got ${actual}`;
}

function formatValue(value: unknown, scrubText: (text: string) => string): string {
  if (value === undefined) {
    return 'nothing';
  }

  return cutText(scrubText(JSON.stringify(value)));
}

const textLimit = 120;

function cutText(text: string): string {
  return text.length > textLimit ? `${text.slice(0, textLimit - 1)}…` : text;
}

function formatPath(search: MismatchSearch): string {
  return cutText(search.scrubText(formatDataPath(search.path)));
}
