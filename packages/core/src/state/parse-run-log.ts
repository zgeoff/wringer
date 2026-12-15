import { isRecord } from '@zgeoff/std';
import { WringerError } from '../wringer-error.ts';
import { runEventSchema } from './run-event.ts';
import type { RunEvent } from './run-event.ts';

export interface LoggedEvent {
  // The event's line in the log, counted from 1.
  readonly line: number;
  readonly event: RunEvent;
}

export interface RunLog {
  // True for a log whose run an older version started: its first event holds a fingerprint.
  readonly outdated: boolean;
  readonly entries: readonly LoggedEvent[];
}

// An event counts once its line ends: the next append cuts a last line with no newline, even one
// that parses, so a reader skips it too. A whole line that is no event is corruption, except in a
// log an older version started, where a line of an old shape is skipped.
export function parseRunLog(text: string): RunLog {
  const lines = text
    .slice(0, text.lastIndexOf('\n') + 1)
    .split('\n')
    .slice(0, -1)
    .map((line) => parseJSONLine(line));

  const outdated = isOutdatedStart(lines[0]);

  const entries = lines.flatMap((value, index): LoggedEvent[] => {
    const current = outdated && index === 0 ? toCurrentStart(value) : value;
    const parsed = runEventSchema.safeParse(current);

    if (parsed.success) {
      return [{ line: index + 1, event: parsed.data }];
    }

    if (outdated) {
      return [];
    }

    throw new WringerError('environment', {
      message: `The run log is corrupt: line ${index + 1} is not a run event.`,
    });
  });

  return { outdated, entries };
}

function parseJSONLine(line: string): unknown {
  try {
    const parsed: unknown = JSON.parse(line);

    return parsed;
  } catch {
    return undefined;
  }
}

function isOutdatedStart(value: unknown): boolean {
  return isRecord(value) && value['type'] === 'run-started' && Object.hasOwn(value, 'fingerprint');
}

function toCurrentStart(value: unknown): unknown {
  if (!isRecord(value)) {
    return value;
  }

  const { fingerprint: _fingerprint, ...start } = value;

  return start;
}
