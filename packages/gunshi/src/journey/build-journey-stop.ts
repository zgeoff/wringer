import type { JourneyScript } from './build-journey-script.ts';
import type { JourneyCall } from './collect-journey-calls.ts';
import { findStatementSpan } from './find-statement-span.ts';
import type { TraceEntry } from './parse-journey-trace.ts';
import type { JourneyStop } from './types.ts';

export interface StopInput {
  readonly script: JourneyScript;
  readonly reason: JourneyStop['reason'];

  // The exit code of bash, or of the signal that killed it.
  readonly exitCode: number;

  // What the `ERR` trap wrote: `<line> <exit code>`, or null when it wrote nothing.
  readonly trapped: string | null;
  readonly trace: readonly TraceEntry[];

  // A call whose data went to a payload file holds the file's data, or null when the file is gone.
  readonly calls: readonly JourneyCall[];

  // The script's stderr, where bash reports a syntax error with the script's path and the line.
  readonly stderr: string;
  readonly scriptPath: string;
}

// Where and why a journey stopped: the line the `ERR` trap gave, or the line of bash's own syntax
// error, or the last line bash traced before a timeout. The last failed call of the statement that
// holds the line gives the stop its line, its error and its data, and the command as bash ran it.
export function buildJourneyStop(input: StopInput): JourneyStop {
  const trapped = parseTrapped(input.trapped);

  const stopLine =
    (input.reason === 'command' ? trapped?.line : undefined) ??
    findSyntaxErrorLine(input.stderr, input.scriptPath) ??
    input.trace.at(-1)?.line ??
    1;

  const span = findStatementSpan(input.script.lines.join('\n'), stopLine) ?? {
    startLine: stopLine,
    endLine: stopLine,
    text: null,
  };

  const failed =
    input.calls.findLast(
      (call) =>
        !call.envelope.ok &&
        call.line !== null &&
        span.startLine <= call.line &&
        call.line <= span.endLine,
    ) ?? null;

  // With no failed call, a statement over several lines has no one line to blame, so the stop
  // gives its first line and its whole text.
  const wholeStatement = failed === null && span.startLine < span.endLine ? span.text : null;
  const line = failed?.line ?? (wholeStatement === null ? stopLine : span.startLine);

  // In a pipeline, bash traces each command of the line, so the failed call's words pick its own.
  const callWords = failed?.envelope.command.replaceAll('.', ' ') ?? null;
  const traced = input.trace.filter((entry) => entry.line === line);

  const shell =
    wholeStatement ??
    (callWords === null ? undefined : traced.findLast((entry) => entry.text.includes(callWords)))
      ?.text ??
    traced.at(-1)?.text ??
    input.script.lines[line - 1]?.trim() ??
    '';

  const step = input.script.steps.find((item) => item.startLine <= line && line <= item.endLine);
  const truncatedPath = failed?.envelope.truncatedPath;

  return {
    step: step?.number ?? null,
    line,
    reason: input.reason,
    shell,
    exitCode: (input.reason === 'command' ? trapped?.exitCode : undefined) ?? input.exitCode,
    error: failed?.envelope.error ?? null,
    data: failed === null ? null : cutStopData(failed.envelope.data),
    ...(truncatedPath === undefined ? {} : { truncatedPath }),
    expect: step?.prose ?? null,
  };
}

function parseTrapped(
  text: string | null,
): { readonly line: number; readonly exitCode: number } | null {
  const groups = /^(?<line>\d+) (?<code>\d+)\s*$/u.exec(text ?? '')?.groups;

  if (groups === undefined) {
    return null;
  }

  const line = Number(groups['line']);

  return line > 0 ? { line, exitCode: Number(groups['code']) } : null;
}

// Bash starts its own message with the path of the script it runs, so a line a command printed
// never reads as one.
function findSyntaxErrorLine(stderr: string, scriptPath: string): number | undefined {
  const prefix = `${scriptPath}: line `;

  for (const entry of stderr.split('\n')) {
    const found = entry.startsWith(prefix)
      ? /^(?<line>\d+): syntax error/u.exec(entry.slice(prefix.length))?.groups?.['line']
      : undefined;

    if (found !== undefined) {
      return Number(found);
    }
  }

  return undefined;
}

const stopDataCapBytes = 8 * 1024;

// Data over the cap becomes the start of its JSON text, so the stop still shows what came back.
function cutStopData(data: unknown): unknown {
  const text = JSON.stringify(data ?? null);

  if (Buffer.byteLength(text) <= stopDataCapBytes) {
    return data ?? null;
  }

  return Buffer.from(text).subarray(0, stopDataCapBytes).toString('utf8');
}
