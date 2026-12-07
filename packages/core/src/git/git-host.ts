import type { ProcessResult } from '../host/run-process.ts';
import type { GitRequest } from './run-git.ts';

// The git and disk operations a command's git reads need.
export interface GitHost {
  readonly runGit: (request: GitRequest) => Promise<ProcessResult>;
  readonly runGitBytes: (request: GitRequest) => Promise<Uint8Array>;
  readonly removeDirectory: (path: string) => Promise<void>;
}
