import { formatDataPath } from './format-data-path.ts';
import { isDataRecord } from './is-data-record.ts';
import type { DataPath } from './parse-data-path.ts';

// An object matches when each of its keys matches the same key of the actual object, which may hold
// more keys. An array matches an array of the same length, element by element. Any other value
// matches an equal value of the same JSON type.
export function collectDataMismatches(expected: unknown, actual: unknown): string[] {
  return collectMismatchesAt(expected, actual, []);
}

function collectMismatchesAt(expected: unknown, actual: unknown, path: DataPath): string[] {
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual)) {
      return [formatMismatch(path, expected, actual)];
    }

    if (actual.length !== expected.length) {
      return [`${formatDataPath(path)}: expected ${expected.length} items, got ${actual.length}`];
    }

    return expected.flatMap((item: unknown, index) =>
      collectMismatchesAt(item, actual[index], [...path, index]),
    );
  }

  if (isDataRecord(expected)) {
    if (!isDataRecord(actual)) {
      return [formatMismatch(path, expected, actual)];
    }

    return Object.entries(expected).flatMap(([key, value]) => {
      const actualValue = Object.hasOwn(actual, key) ? actual[key] : undefined;

      return collectMismatchesAt(value, actualValue, [...path, key]);
    });
  }

  return expected === actual ? [] : [formatMismatch(path, expected, actual)];
}

function formatMismatch(path: DataPath, expected: unknown, actual: unknown): string {
  return `${formatDataPath(path)}: expected ${formatDataValue(expected)}, got ${formatDataValue(actual)}`;
}

const valueTextLimit = 120;

function formatDataValue(value: unknown): string {
  if (value === undefined) {
    return 'nothing';
  }

  const text = JSON.stringify(value);

  return text.length > valueTextLimit ? `${text.slice(0, valueTextLimit - 1)}…` : text;
}
