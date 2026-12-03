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

export interface DataScrubber {
  readonly scrubText: (text: string) => string;
  readonly scrubValue: (value: unknown) => unknown;
}

export interface DataCheckOutcome {
  readonly failure: WringerError | null;

  // The scrubbed value at the `get` path, or null without a path or on a failure.
  readonly got: { readonly value: unknown } | null;
}

// Checks the data as the envelope prints it, its JSON form, so a `Date` compares as its text. The
// `get` value comes from the scrubbed data, the copy the envelope holds, so a key the scrubber
// renamed fails the check. A failure keeps the data, so the envelope shows the actual value.
export function pickDataCheckOutcome(
  data: unknown,
  checks: DataChecks,
  scrubber: DataScrubber,
): DataCheckOutcome {
  const json = toJSONData(data);

  // Data with no JSON form fails later, when dispatch caps it.
  if (json === undefined) {
    return { failure: null, got: null };
  }

  if (checks.expectData !== undefined) {
    const mismatches = collectDataMismatches(checks.expectData.value, json, scrubber.scrubText);

    if (mismatches.length > 0) {
      return {
        failure: new WringerError('check-failed', {
          message: `The data does not match --expect-data: ${formatMismatchList(mismatches)}.`,
          hint: "Read the envelope's data for the actual values.",
          data,
        }),
        got: null,
      };
    }
  }

  if (checks.get === undefined) {
    return { failure: null, got: null };
  }

  const value = findDataValue(scrubber.scrubValue(json), checks.get);

  if (value === undefined) {
    return {
      failure: new WringerError('check-failed', {
        message: `The data holds no value at \`${formatDataPath(checks.get)}\`.`,
        hint: "Read the envelope's data for the paths it holds.",
        data,
      }),
      got: null,
    };
  }

  return { failure: null, got: { value } };
}

function toJSONData(data: unknown): unknown {
  try {
    const text = JSON.stringify(data ?? null);
    const parsed: unknown = JSON.parse(text);

    return parsed;
  } catch {
    return undefined;
  }
}

const listedMismatchLimit = 20;

// The run's log caps each event, so a long list keeps its first differences and counts the rest.
function formatMismatchList(mismatches: readonly string[]): string {
  const listed = mismatches.slice(0, listedMismatchLimit).join('; ');
  const more = mismatches.length - listedMismatchLimit;

  return more > 0 ? `${listed}; and ${more} more` : listed;
}
