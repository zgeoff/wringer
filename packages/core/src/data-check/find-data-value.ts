import { isDataRecord } from './is-data-record.ts';
import type { DataPath } from './parse-data-path.ts';

// Undefined when the path holds no value: a key the object lacks, an index past the end, or a step
// into a value that is not an object or an array.
export function findDataValue(data: unknown, path: DataPath): unknown {
  let value = data;

  for (const part of path) {
    if (!hasPart(value, part)) {
      return undefined;
    }

    value = value[part];
  }

  return value;
}

function hasPart(
  value: unknown,
  part: string | number,
): value is Readonly<Record<string | number, unknown>> {
  if (typeof part === 'number') {
    return Array.isArray(value) && part < value.length;
  }

  return isDataRecord(value) && Object.hasOwn(value, part);
}
