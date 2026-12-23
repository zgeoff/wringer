import { createWindowsJobs } from './create-windows-jobs.ts';
import type { WindowsJobs } from './create-windows-jobs.ts';

const jobsCache: { jobs: WindowsJobs | null } = { jobs: null };

// The jobs of this process, whose system library loads at the first call.
export function readWindowsJobs(): WindowsJobs {
  jobsCache.jobs ??= createWindowsJobs();

  return jobsCache.jobs;
}
