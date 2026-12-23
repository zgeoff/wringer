import { WringerError } from '../wringer-error.ts';
import { buildGroupSpawnOptions } from './build-group-spawn-options.ts';
import { buildSpawnError } from './build-spawn-error.ts';
import { closeProcessGroup } from './close-process-group.ts';
import { killProcessGroup } from './kill-process-group.ts';
import { openProcessGroup } from './open-process-group.ts';
import { readStreamChunks } from './read-stream-chunks.ts';
import { readStreamLines } from './read-stream-lines.ts';

export interface FollowProcessRequest {
  readonly argv: readonly string[];
  readonly signal: AbortSignal;
  readonly onLine: (line: string) => void;
}

export interface FollowResult {
  readonly exitCode: number;

  // The end of stderr, so a long follow keeps a bounded tail, such as ssh's reason it failed.
  readonly stderr: string;
}

const stderrTailLength = 4096;

// How long the last output of a command that ended gets to arrive.
const outputDrainMs = 2000;

// The command runs in a process group of its own, and the signal kills the whole group: a child
// the command started, such as a `sleep` under `sh -c`, would otherwise keep stdout open, and the
// follow would never end.
export async function followProcess(request: FollowProcessRequest): Promise<FollowResult> {
  const [command] = request.argv;
  const executable = resolveExecutable(command);

  const plan = pickFollowPlan({
    argv: request.argv,
    executable,
    aborted: request.signal.aborted,
  });

  if (plan instanceof WringerError) {
    throw plan;
  }

  if (!plan.start) {
    return { exitCode: 0, stderr: '' };
  }

  const child = spawnFollowed(plan.argv);

  // A process that left the group, such as a daemon, can hold the pipes open for good, so the reads
  // end a bounded time after the command does.
  const giveUp = new AbortController();

  let drain: ReturnType<typeof setTimeout> | undefined;

  // stderr is read as it comes, so a full pipe never stalls the command.
  const stderr = readStreamTail(child.stderr, stderrTailLength, giveUp.signal);

  const killGroup = (): void => {
    killProcessGroup(child.pid);
  };

  request.signal.addEventListener('abort', killGroup, { once: true });

  // A child the command left behind is killed as the command exits: it may hold stdout open, and
  // nothing could stop it once the abort is unwired. A reader or callback that throws stops the
  // group too, so nothing runs on unread.
  const watchExit = async (): Promise<number> => {
    const exitCode = await child.exited;

    killGroup();

    drain = setTimeout(() => {
      giveUp.abort();
    }, outputDrainMs);

    return exitCode;
  };

  const exited = watchExit();

  try {
    for await (const line of readStreamLines(child.stdout, giveUp.signal)) {
      request.onLine(line);
    }

    const [exitCode, tail] = await Promise.all([exited, stderr]);

    return { exitCode, stderr: tail };
  } catch (error) {
    killGroup();

    await Promise.allSettled([child.exited, stderr]);

    throw error;
  } finally {
    clearTimeout(drain);

    request.signal.removeEventListener('abort', killGroup);

    closeProcessGroup(child.pid);
  }
}

function resolveExecutable(command: string | undefined): string | null {
  if (command === undefined) {
    return null;
  }

  return Bun.which(command);
}

interface FollowPlanInput {
  readonly argv: readonly string[];
  readonly executable: string | null;
  readonly aborted: boolean;
}

type FollowPlan =
  | { readonly start: false }
  | { readonly start: true; readonly argv: readonly string[] };

function pickFollowPlan(input: FollowPlanInput): FollowPlan | WringerError {
  const [command, ...args] = input.argv;

  if (command === undefined) {
    return new WringerError('usage', { message: 'A follow needs a command.' });
  }

  if (input.executable === null) {
    return new WringerError('environment', {
      message: `The command ${command} is not on the PATH.`,
      hint: `Install ${command}, or put it on the PATH.`,
    });
  }

  if (input.aborted) {
    return { start: false };
  }

  return { start: true, argv: [input.executable, ...args] };
}

function spawnFollowed(argv: readonly string[]) {
  try {
    const child = Bun.spawn([...argv], {
      ...buildGroupSpawnOptions(),
      stdin: 'ignore',
      stdout: 'pipe',
      stderr: 'pipe',
    });

    openProcessGroup(child.pid, { endsWithOwner: false });

    return child;
  } catch (error) {
    throw buildSpawnError(argv.join(' '), error);
  }
}

async function readStreamTail(
  stream: ReadableStream<Uint8Array>,
  length: number,
  signal: AbortSignal,
): Promise<string> {
  const decoder = new TextDecoder();

  let tail = '';

  for await (const chunk of readStreamChunks(stream, signal)) {
    tail = `${tail}${decoder.decode(chunk, { stream: true })}`.slice(-length);
  }

  return `${tail}${decoder.decode()}`.slice(-length);
}
