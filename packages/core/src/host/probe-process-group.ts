import { isErrorCode } from '../is-error-code.ts';
import { readWindowsJobs } from './windows-jobs/read-windows-jobs.ts';

export interface ProbeProcessGroupHost {
  kill: (pid: number, signal: 0) => void;
  platform: NodeJS.Platform;
}

const processHost: ProbeProcessGroupHost = {
  kill: (pid, signal) => {
    process.kill(pid, signal);
  },
  platform: process.platform,
};

// Whether a process of the group exists. Signal 0 sends nothing, and a negative PID names the group.
// `EPERM` means a live group of another user, except on darwin, where a group of only unreaped
// zombies answers it. On Linux such a group still reads as live.
export function probeProcessGroup(pid: number, host: ProbeProcessGroupHost = processHost): boolean {
  if (host.platform === 'win32') {
    return readWindowsJobs().probe(pid);
  }

  try {
    host.kill(-pid, 0);

    return true;
  } catch (error) {
    return host.platform !== 'darwin' && isErrorCode(error, 'EPERM');
  }
}
