import { appendFile } from 'node:fs/promises';
import { createDirectory } from '../file-system/create-directory.ts';
import { removeDirectory } from '../file-system/remove-directory.ts';
import { buildGroupSpawnOptions } from '../host/build-group-spawn-options.ts';
import { killProcessGroup } from '../host/kill-process-group.ts';
import { openProcessGroup } from '../host/open-process-group.ts';
import { probeProcessGroup } from '../host/probe-process-group.ts';
import { runProcess } from '../host/run-process.ts';
import type { ProcessRequest, ProcessResult } from '../host/run-process.ts';
import { createSocketFolder } from '../supervisor/create-socket-folder.ts';
import { listenSupervisorSocket } from '../supervisor/listen-supervisor-socket.ts';
import type {
  SupervisorSocket,
  SupervisorSocketOptions,
} from '../supervisor/listen-supervisor-socket.ts';
import { buildLaunchGuard } from './build-launch-guard.ts';

export interface AppSpawnOptions {
  readonly cwd: string;
  readonly env: Readonly<Record<string, string | undefined>>;
}

export interface AppProcess {
  readonly pid: number;
  readonly stdout: ReadableStream<Uint8Array>;
  readonly stderr: ReadableStream<Uint8Array>;
  readonly exited: Promise<number>;
}

// Everything the launch reads from or does to this machine.
export interface LaunchHost {
  readonly guard: readonly string[];
  readonly cwd: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly spawnApp: (argv: readonly string[], options: AppSpawnOptions) => AppProcess;
  readonly appendLog: (path: string, text: string) => Promise<void>;
  readonly createDirectory: (path: string) => Promise<void>;

  // Returns the socket's path, in the temp folder when the preferred path is too long for a socket.
  readonly createSocketFolder: (preferredSocket: string) => Promise<string>;
  readonly removeDirectory: (path: string) => Promise<void>;
  readonly listenSupervisorSocket: (options: SupervisorSocketOptions) => Promise<SupervisorSocket>;

  // False on Windows, where the only way to stop an app from outside ends it at once.
  readonly canSignalApp: boolean;
  readonly killProcessGroup: (pid: number, signal?: NodeJS.Signals) => void;

  // True while a process of the group exists.
  readonly probeProcessGroup: (pid: number) => boolean;
  readonly runProcess: (request: ProcessRequest) => Promise<ProcessResult>;
}

// The app gets a process group of its own, so a stop can signal every process it started.
export function readLaunchHost(): LaunchHost {
  const setprivPath = process.platform === 'win32' ? null : Bun.which('setpriv');

  return {
    guard: buildLaunchGuard(setprivPath),
    cwd: process.cwd(),
    env: { ...process.env },
    spawnApp: (argv, options) => {
      const app = Bun.spawn([...argv], {
        ...buildGroupSpawnOptions(),
        cwd: options.cwd,
        env: { ...options.env },
        stdin: 'ignore',
        stdout: 'pipe',
        stderr: 'pipe',
      });

      openProcessGroup(app.pid, { endsWithOwner: true });

      return app;
    },
    appendLog: appendFile,
    createDirectory,
    createSocketFolder,
    removeDirectory,
    listenSupervisorSocket,
    canSignalApp: process.platform !== 'win32',
    killProcessGroup,
    probeProcessGroup,
    runProcess,
  };
}
