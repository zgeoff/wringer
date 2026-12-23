import { randomUUID } from 'node:crypto';
import { toWringerError } from '../to-wringer-error.ts';
import { WringerError } from '../wringer-error.ts';
import { findRemoteStopFailure } from './find-remote-stop-failure.ts';
import { findSSHRefusal } from './find-ssh-refusal.ts';
import { followProcess } from './follow-process.ts';
import type { Host } from './host.ts';
import { quoteShellWord } from './quote-shell-word.ts';
import { runProcess } from './run-process.ts';
import type { ProcessResult } from './run-process.ts';

export interface PrefixLayer {
  readonly argv: readonly string[];

  // `true` when this layer hands the rest of the command to a shell as one string, such as
  // `sh -c` or `docker exec <container> sh -c`.
  readonly shell: boolean;
}

export interface SSHOptions {
  readonly destination: string;
  readonly readOnlyUser?: string;
  readonly prefix?: readonly PrefixLayer[];
  readonly binary?: string;
}

// ssh exits 255 when it fails to connect or log in; any other code is the remote command's.
const sshConnectionFailedExitCode = 255;
const stopTimeoutMs = 10_000;
const defaultStopSignalWaitMs = 1000;
const stopPollMs = 100;

interface RemoteIO {
  readonly stdin?: string | undefined;
  readonly signal?: AbortSignal | undefined;
}

export function ssh(options: SSHOptions): Host {
  return makeSSHHost(options, defaultStopSignalWaitMs);
}

// A stop waits up to `stopSignalWaitMs` after each signal for the remote group to exit.
export function makeSSHHost(options: SSHOptions, stopSignalWaitMs: number): Host {
  const stopSignalPolls = Math.ceil(stopSignalWaitMs / stopPollMs);

  return {
    kind: 'ssh',
    run: async (request) => {
      throwSSHRefusal();

      const user = request.access === 'read-only' ? options.readOnlyUser : undefined;
      const prefix = options.prefix ?? [];
      const groupFile = `/tmp/wringer-${randomUUID()}.pgid`;

      const sendRemote = (argv: readonly string[], io: RemoteIO) =>
        runProcess({
          argv: buildSSHArgv({
            binary: options.binary ?? 'ssh',
            destination: options.destination,
            user,
            terminal: false,
            remote: buildRemoteCommand(argv, prefix),
          }),
          ...io,
        });

      const stops: Promise<ProcessResult>[] = [];

      const stopRemote = (): void => {
        stops.push(
          sendRemote(buildGroupStopArgv(groupFile, stopSignalPolls), {
            signal: AbortSignal.timeout(stopTimeoutMs),
          }),
        );
      };

      request.signal?.addEventListener('abort', stopRemote, { once: true });

      const running = sendRemote(buildGroupedArgv(request.argv, groupFile), {
        stdin: request.stdin,
        signal: request.signal,
      });

      const [ran] = await Promise.allSettled([running]);

      request.signal?.removeEventListener('abort', stopRemote);

      const stopped = await Promise.allSettled(stops);

      const stopFailure = findRemoteStopFailure(stopped);

      // A stop that failed can leave the remote command running, so the caller hears of it.
      if (ran.status === 'rejected') {
        const failure = toWringerError(ran.reason);

        throw stopFailure === null
          ? failure
          : new WringerError(failure.code, {
              message: `${failure.message} The remote command may still run: ${stopFailure}`,
              hint: `Check ${options.destination} for the command, and stop it by hand.`,
            });
      }

      if (ran.value.exitCode === sshConnectionFailedExitCode) {
        throw buildConnectionError(options.destination, ran.value.stderr);
      }

      return ran.value;
    },
    follow: async (request) => {
      throwSSHRefusal();

      const user = request.access === 'read-only' ? options.readOnlyUser : undefined;

      // Killing the local ssh leaves a plain remote command running, and an idle `tail -f` never
      // notices. A forced terminal makes sshd hang it up; the terminal ends each line with `\r`,
      // and merges stderr into stdout, so the remote shell drops stderr before the terminal.
      const followed = await followProcess({
        argv: buildSSHArgv({
          binary: options.binary ?? 'ssh',
          destination: options.destination,
          user,
          terminal: true,
          remote: `${buildRemoteCommand(request.argv, options.prefix ?? [])} 2>/dev/null`,
        }),
        signal: request.signal,
        onLine: (line) => {
          request.onLine(line.replace(/\r$/u, ''));
        },
      });

      // Only ssh's own diagnostics reach its stderr, since the terminal carries the remote's.
      if (followed.exitCode === sshConnectionFailedExitCode && !request.signal.aborted) {
        throw buildConnectionError(options.destination, followed.stderr);
      }

      return followed.exitCode;
    },
  };
}

function throwSSHRefusal(): void {
  const refusal = findSSHRefusal();

  if (refusal !== null) {
    throw refusal;
  }
}

interface SSHArgvInput {
  readonly binary: string;
  readonly destination: string;
  readonly user: string | undefined;
  readonly terminal: boolean;
  readonly remote: string;
}

function buildSSHArgv(input: SSHArgvInput): readonly string[] {
  const login = input.user === undefined ? [] : ['-l', input.user];
  const terminal = input.terminal ? ['-tt'] : [];

  return [
    input.binary,
    '-o',
    'BatchMode=yes',
    ...terminal,
    ...login,
    '--',
    input.destination,
    input.remote,
  ];
}

// ssh hands its command to the remote login shell, so the outermost layer always parses through a
// shell. Each prefix layer with `shell: true` parses its rest once more, so the rest is quoted once
// more, from the innermost layer out.
function buildRemoteCommand(argv: readonly string[], prefix: readonly PrefixLayer[]): string {
  let words = argv;

  for (const layer of prefix.toReversed()) {
    words = layer.shell ? [...layer.argv, joinShellWords(words)] : [...layer.argv, ...words];
  }

  return joinShellWords(words);
}

function joinShellWords(words: readonly string[]): string {
  return words.map((word) => quoteShellWord(word)).join(' ');
}

// An abort can land before the remote command records its group, so the stop waits 2 s for the
// file. SIGINT goes first, so psql cancels its query on the server; SIGTERM and SIGKILL follow to
// what still runs, each once the wait after the one before has passed. dash's `kill` refuses `--`.
const groupStopScript = [
  'i=0',
  'while [ ! -f "$1" ] && [ "$i" -lt 20 ]; do sleep 0.1; i=$((i + 1)); done',
  'group=$(cat "$1" 2>/dev/null) || exit 0',
  'for signal in INT TERM KILL; do',
  '  kill -"$signal" "-$group" 2>/dev/null || break',
  '  i=0',
  '  while kill -0 "-$group" 2>/dev/null && [ "$i" -lt "$2" ]; do sleep 0.1; i=$((i + 1)); done',
  'done',
  'rm -f "$1"',
].join('\n');

function buildGroupStopArgv(groupFile: string, signalPolls: number): readonly string[] {
  return ['sh', '-c', groupStopScript, 'wringer', groupFile, String(signalPolls)];
}

// Killing the local ssh leaves the remote command running, so the command runs in a group of its
// own under `setsid`, which needs no terminal. The group's own shell records it in `groupFile`, so
// a stop that finds the file finds a group that exists. stdin reaches the command through fd 3.
const groupedScript = [
  'exec 3<&0',
  `setsid sh -c 'echo "$$" > "$1"; exec sh -c "$2"' wringer "$1" "$2" <&3 3<&- & child=$!`,
  'exec 3<&-',
  'wait "$child"',
  'status=$?',

  // A background process can hold ssh's output open after the command exits, so a watcher that
  // holds none of ssh's pipes keeps the file until the whole group has exited.
  '(while kill -0 "-$child" 2>/dev/null; do sleep 0.1; done; rm -f "$1") </dev/null >/dev/null 2>&1 &',
  'exit "$status"',
].join('\n');

function buildGroupedArgv(argv: readonly string[], groupFile: string): readonly string[] {
  return ['sh', '-c', groupedScript, 'wringer', groupFile, joinShellWords(argv)];
}

function buildConnectionError(destination: string, stderr: string): WringerError {
  return new WringerError('environment', {
    message: `ssh could not reach ${destination}: ${stderr.trim()}`,
    hint: 'Check that the host is up and that ssh logs in without a prompt.',
  });
}
