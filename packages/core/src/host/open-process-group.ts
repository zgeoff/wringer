import type { WindowsJobOptions } from './windows-jobs/create-windows-jobs.ts';
import { readWindowsJobs } from './windows-jobs/read-windows-jobs.ts';

// Lets `killProcessGroup` and `probeProcessGroup` reach a child spawned with
// `buildGroupSpawnOptions`. Call it in the same tick as the spawn. A group on Linux and macOS exists
// from the spawn, so only Windows has something to open.
export function openProcessGroup(pid: number, options: WindowsJobOptions): void {
  if (process.platform === 'win32') {
    readWindowsJobs().open(pid, options);
  }
}
