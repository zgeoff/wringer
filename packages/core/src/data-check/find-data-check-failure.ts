import { WringerError } from '../wringer-error.ts';
import { collectDataMismatches } from './collect-data-mismatches.ts';
import { findDataValue } from './find-data-value.ts';
import { formatDataPath } from './format-data-path.ts';
import type { DataPath } from './parse-data-path.ts';
import type { ExpectedData } from './parse-expected-data.ts';

export interface DataChecks {
  readonly expectData?: ExpectedData | undefined;
  readonly get?: DataPath | undefined;
}

// The failure of a command whose data passed its own schema but fails `--expect-data`, or holds no
// value at the `--get` path. The failure keeps the data, so the envelope shows the actual value.
export function findDataCheckFailure(data: unknown, checks: DataChecks): WringerError | null {
  if (checks.expectData !== undefined) {
    const mismatches = collectDataMismatches(checks.expectData.value, data);

    if (mismatches.length > 0) {
      return new WringerError('check-failed', {
        message: `The data does not match --expect-data: ${mismatches.join('; ')}.`,
        hint: "Read the envelope's data for the actual values.",
        data,
      });
    }
  }

  if (checks.get !== undefined && findDataValue(data, checks.get) === undefined) {
    return new WringerError('check-failed', {
      message: `The data holds no value at \`${formatDataPath(checks.get)}\`.`,
      hint: "Read the envelope's data for the paths it holds.",
      data,
    });
  }

  return null;
}
