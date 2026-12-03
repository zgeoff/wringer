import { journeyLineVariable } from '@wringer/core';

export interface TraceEntry {
  readonly line: number;
  readonly text: string;
}

const entryPattern = /^\++(?<line>\d+): (?<text>.*)$/u;

// The script's own traps trace their commands too: the line hand-off before each command, and the
// `ERR` trap's first two commands before it turns the trace off.
const trapPatterns = [new RegExp(`^${journeyLineVariable}=\\d+$`, 'u'), /^wringer_status=\d+$/u];
const traceOffText = 'set +x';

// The commands bash traced, in order, each with the file line it ran on, without the script's own.
export function parseJourneyTrace(text: string): readonly TraceEntry[] {
  return text.split('\n').flatMap((entry) => {
    const groups = entryPattern.exec(entry)?.groups;
    const traced = groups?.['text'];

    if (
      traced === undefined ||
      traced === traceOffText ||
      trapPatterns.some((pattern) => pattern.test(traced))
    ) {
      return [];
    }

    return [{ line: Number(groups?.['line']), text: traced }];
  });
}
