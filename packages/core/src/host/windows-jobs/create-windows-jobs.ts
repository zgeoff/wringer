import { FFIType, dlopen, ptr } from 'bun:ffi';

export interface WindowsJobOptions {
  // True for a job whose processes Windows ends when this process ends, a crash included.
  readonly endsWithOwner: boolean;
}

export interface WindowsJobs {
  // Puts a child in a job of its own. Call it in the same tick as the spawn, while the runtime's own
  // handle keeps the ID on that child. It throws for a running child that it cannot put in a job.
  readonly open: (pid: number, options: WindowsJobOptions) => void;

  // Ends every process in the child's job. Does nothing for a child with no open job.
  readonly kill: (pid: number) => void;

  // True while a process of the child's job runs.
  readonly probe: (pid: number) => boolean;

  // Lets go of the child, and leaves what it started running.
  readonly close: (pid: number) => void;
}

interface WindowsJob {
  readonly job: bigint;

  // While this handle is open, Windows gives the child's ID to no other process.
  readonly process: bigint;
}

const canTerminate = 0x00_01;
const canSetQuota = 0x01_00;
const canWait = 0x10_00_00;
const noHandle = 0n;
const killedExitCode = 1;

// Windows has no process groups. A job holds a child and everything the child starts, also after the
// child itself exits, so a kill needs no walk over process IDs that Windows may have reused.
export function createWindowsJobs(): WindowsJobs {
  const kernel = loadKernel();

  const jobs = new Map<number, WindowsJob>();

  const close = (pid: number): void => {
    const open = jobs.get(pid);

    if (open !== undefined) {
      jobs.delete(pid);
      kernel.closeHandle(open.job);
      kernel.closeHandle(open.process);
    }
  };

  return {
    open: (pid, options) => {
      const process = kernel.openProcess(canTerminate | canSetQuota | canWait, 0, pid);

      if (process === noHandle) {
        throw new Error(`OpenProcess failed with error ${kernel.readLastError()}`);
      }

      try {
        const job = createJob(kernel, process, options);

        close(pid);

        jobs.set(pid, { job, process });
      } catch (error) {
        kernel.closeHandle(process);
        throw error;
      }
    },
    kill: (pid) => {
      const open = jobs.get(pid);

      if (open !== undefined) {
        const isKilled = kernel.terminateJob(open.job, killedExitCode) !== 0;
        const code = kernel.readLastError();

        kernel.terminateProcess(open.process, killedExitCode);

        if (!isKilled) {
          throw new Error(`TerminateJobObject failed with error ${code}`);
        }
      }
    },
    probe: (pid) => {
      const open = jobs.get(pid);

      return open !== undefined && readActiveProcesses(kernel, open.job) > 0;
    },
    close,
  };
}

// Node and Bun have no binding for jobs, so these are the system calls through Bun's FFI.
function loadKernel() {
  const library = dlopen('kernel32.dll', {
    CreateJobObjectW: { args: [FFIType.ptr, FFIType.ptr], returns: FFIType.i64 },
    SetInformationJobObject: {
      args: [FFIType.i64, FFIType.i32, FFIType.ptr, FFIType.u32],
      returns: FFIType.i32,
    },
    QueryInformationJobObject: {
      args: [FFIType.i64, FFIType.i32, FFIType.ptr, FFIType.u32, FFIType.ptr],
      returns: FFIType.i32,
    },
    AssignProcessToJobObject: { args: [FFIType.i64, FFIType.i64], returns: FFIType.i32 },
    TerminateJobObject: { args: [FFIType.i64, FFIType.u32], returns: FFIType.i32 },
    TerminateProcess: { args: [FFIType.i64, FFIType.u32], returns: FFIType.i32 },
    WaitForSingleObject: { args: [FFIType.i64, FFIType.u32], returns: FFIType.u32 },
    OpenProcess: { args: [FFIType.u32, FFIType.i32, FFIType.u32], returns: FFIType.i64 },
    CloseHandle: { args: [FFIType.i64], returns: FFIType.i32 },
    GetLastError: { args: [], returns: FFIType.u32 },
  });

  return {
    createJob: library.symbols.CreateJobObjectW,
    setJob: library.symbols.SetInformationJobObject,
    queryJob: library.symbols.QueryInformationJobObject,
    assignProcess: library.symbols.AssignProcessToJobObject,
    terminateJob: library.symbols.TerminateJobObject,
    terminateProcess: library.symbols.TerminateProcess,
    waitForObject: library.symbols.WaitForSingleObject,
    openProcess: library.symbols.OpenProcess,
    closeHandle: library.symbols.CloseHandle,
    readLastError: library.symbols.GetLastError,
  };
}

type Kernel = ReturnType<typeof loadKernel>;

// A job that holds the process already.
function createJob(kernel: Kernel, process: bigint, options: WindowsJobOptions): bigint {
  const job = kernel.createJob(null, null);

  if (job === noHandle) {
    throw new Error(`CreateJobObjectW failed with error ${kernel.readLastError()}`);
  }

  try {
    updateJobLimits(kernel, job, options);
    assignProcess(kernel, job, process);
  } catch (error) {
    kernel.closeHandle(job);
    throw error;
  }

  return job;
}

const extendedLimitClass = 9;
const extendedLimitBytes = 144;
const limitFlagsAt = 16;
const killOnJobClose = 0x20_00;

function updateJobLimits(kernel: Kernel, job: bigint, options: WindowsJobOptions): void {
  const limits = new Uint8Array(extendedLimitBytes);

  const flags = options.endsWithOwner ? killOnJobClose : 0;

  new DataView(limits.buffer).setUint32(limitFlagsAt, flags, true);

  if (kernel.setJob(job, extendedLimitClass, ptr(limits), limits.byteLength) === 0) {
    throw new Error(`SetInformationJobObject failed with error ${kernel.readLastError()}`);
  }
}

const waitTimedOut = 0x01_02;

// Windows also refuses a process that has exited already, whose job then stays empty.
function assignProcess(kernel: Kernel, job: bigint, process: bigint): void {
  if (kernel.assignProcess(job, process) !== 0) {
    return;
  }

  const code = kernel.readLastError();

  if (kernel.waitForObject(process, 0) === waitTimedOut) {
    throw new Error(`AssignProcessToJobObject failed with error ${code}`);
  }
}

const accountingClass = 1;
const accountingBytes = 48;
const activeProcessesAt = 40;

function readActiveProcesses(kernel: Kernel, job: bigint): number {
  const accounting = new Uint8Array(accountingBytes);

  if (kernel.queryJob(job, accountingClass, ptr(accounting), accounting.byteLength, null) === 0) {
    throw new Error(`QueryInformationJobObject failed with error ${kernel.readLastError()}`);
  }

  return new DataView(accounting.buffer).getUint32(activeProcessesAt, true);
}
