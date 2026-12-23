import { readWindowsJobs } from './windows-jobs/read-windows-jobs.ts';

// Lets go of a group whose command has ended, and leaves what the command started running. Only
// Windows holds something for a group.
export function closeProcessGroup(pid: number): void {
  if (process.platform === 'win32') {
    readWindowsJobs().close(pid);
  }
}
