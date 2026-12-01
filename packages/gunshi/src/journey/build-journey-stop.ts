import type { JourneyScript } from './build-journey-script.ts';
import type { JourneyCall } from './collect-journey-calls.ts';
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
  readonly calls: readonly JourneyCall[];

  // The script's stdout and stderr, where bash reports a syntax error with its line.
  readonly output: string;
}

// Where and why a journey stopped: the line the `ERR` trap gave, or the last line bash traced
// before a timeout or a syntax error, the command as bash ran it, and the error and data of the
// journey's last CLI call when that call failed on the same line.
export function buildJourneyStop(input: StopInput): JourneyStop {
  const trapped = parseTrapped(input.trapped);

  const line =
    (input.reason === 'command' ? trapped?.line : undefined) ??
    findSyntaxErrorLine(input.output) ??
    input.trace.at(-1)?.line ??
    1;

  const last = input.calls.at(-1);
  const failed = last !== undefined && !last.envelope.ok && last.line === line ? last : null;

  // In a pipeline, bash traces each command of the line, so the failed call's words pick its own.
  const callWords = failed?.envelope.command.replaceAll('.', ' ') ?? null;
  const traced = input.trace.filter((entry) => entry.line === line);

  const shell =
    (callWords === null ? undefined : traced.findLast((entry) => entry.text.includes(callWords)))
      ?.text ??
    traced.at(-1)?.text ??
    input.script.lines[line - 1]?.trim() ??
    '';

  const step = input.script.steps.find((item) => item.startLine <= line && line <= item.endLine);

  return {
    step: step?.number ?? null,
    line,
    reason: input.reason,
    shell,
    exitCode: (input.reason === 'command' ? trapped?.exitCode : undefined) ?? input.exitCode,
    error: failed?.envelope.error ?? null,
    data: failed === null ? null : cutStopData(failed.envelope.data),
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

function findSyntaxErrorLine(output: string): number | undefined {
  const found = /: line (?<line>\d+): syntax error/u.exec(output)?.groups?.['line'];

  return found === undefined ? undefined : Number(found);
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
