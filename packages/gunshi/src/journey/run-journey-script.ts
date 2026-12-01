import { constants } from 'node:os';
import { killProcessGroup } from '@wringer/core';
import invariant from 'tiny-invariant';
import { parseJourneyTrace } from './parse-journey-trace.ts';

export interface JourneyScriptRequest {
  readonly scriptPath: string;
  readonly cwd: string;
  readonly env: Readonly<Record<string, string | undefined>>;

  // When the runner kills the script's process group, in epoch milliseconds.
  readonly stopAtMs: number;

  // When the runner stops waiting for the pipes to close, in epoch milliseconds.
  readonly drainUntilMs: number;
  readonly nowMs: () => number;

  // Called with the file line of each command bash traces, as the trace arrives.
  readonly onTraceLine: (line: number) => void;
}

export interface JourneyScriptExit {
  readonly exitCode: number;
  readonly timedOut: boolean;

  // What bash wrote, unscrubbed, so the caller scrubs each one before it keeps it anywhere.
  readonly stdout: string;
  readonly stderr: string;
  readonly trace: string;
}

// The prelude points bash's trace at this descriptor, so the trace reaches the runner, never a file.
export const journeyTraceFD = 3;
const signalNumbers: Readonly<Record<string, number>> = constants.signals;

// How long the runner waits for the pipes to close once bash has exited, since a command that left
// its process group can hold them open. The wait never runs past the caller's `drainUntilMs`.
const drainGraceMs = 1000;

// Runs the script in a process group of its own, so the deadline stops each command it started.
// The runner reads stdout, stderr and the trace through pipes, and waits on the exit and the
// deadline together.
export async function runJourneyScript(request: JourneyScriptRequest): Promise<JourneyScriptExit> {
  const child = Bun.spawn(['bash', request.scriptPath], {
    cwd: request.cwd,
    env: { ...request.env },
    stdio: ['ignore', 'pipe', 'pipe', 'pipe'],
    detached: true,
  });

  const traceFD = child.stdio[journeyTraceFD];

  invariant(typeof traceFD === 'number', 'Bun gave the trace pipe no descriptor.');

  let pendingTrace = '';

  const sinks = [
    readText(child.stdout, null),
    readText(child.stderr, null),
    readText(Bun.file(traceFD).stream(), (chunk) => {
      const entries = `${pendingTrace}${chunk}`.split('\n');

      pendingTrace = entries.pop() ?? '';

      for (const entry of parseJourneyTrace(entries.join('\n'))) {
        request.onTraceLine(entry.line);
      }
    }),
  ] as const;

  const deadline = Promise.withResolvers<'deadline'>();

  const timer = setTimeout(
    () => {
      deadline.resolve('deadline');
    },
    Math.max(0, request.stopAtMs - request.nowMs()),
  );

  const exited = async (): Promise<'exited'> => {
    await child.exited;

    return 'exited';
  };

  const first = await Promise.race([exited(), deadline.promise]);

  clearTimeout(timer);

  // On the deadline, and after an exit: a command the script left running would outlive it.
  killProcessGroup(child.pid);

  await child.exited;

  await waitForSinks(
    sinks.map((sink) => sink.done),
    Math.min(drainGraceMs, request.drainUntilMs - request.nowMs()),
  );

  await Promise.all(sinks.map((sink) => sink.cancel()));

  const [stdout, stderr, trace] = sinks.map((sink) => sink.read());

  return {
    exitCode: child.exitCode ?? 128 + (signalNumbers[child.signalCode ?? 'SIGKILL'] ?? 9),
    timedOut: first === 'deadline',
    stdout: stdout ?? '',
    stderr: stderr ?? '',
    trace: trace ?? '',
  };
}

interface TextSink {
  readonly done: Promise<void>;
  readonly read: () => string;
  readonly cancel: () => Promise<void>;
}

function readText(
  stream: ReadableStream<Uint8Array>,
  onChunk: ((chunk: string) => void) | null,
): TextSink {
  const reader = stream.getReader();

  // A leading byte order mark stays in the text, so a secret that starts with one is still scrubbed.
  const decoder = new TextDecoder('utf-8', { ignoreBOM: true });

  let text = '';

  const pump = async (): Promise<void> => {
    try {
      for (let next = await reader.read(); !next.done; next = await reader.read()) {
        const chunk = decoder.decode(next.value, { stream: true });

        text += chunk;
        onChunk?.(chunk);
      }
    } catch {
      // A cancelled read rejects, and the text read before it stands.
    }
  };

  return {
    done: pump(),
    read: () => text,
    cancel: async () => {
      try {
        await reader.cancel();
      } catch {
        // A stream that already ended has nothing left to cancel.
      }
    },
  };
}

async function waitForSinks(done: readonly Promise<void>[], graceMs: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const grace = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, Math.max(0, graceMs));
  });

  await Promise.race([Promise.all(done), grace]);

  clearTimeout(timer);
}
