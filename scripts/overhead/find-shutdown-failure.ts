// What `down` printed when it left the run alive, and undefined when the run is stopped: `down`
// passed, or it found no run to stop.
export function findShutdownFailure(exitCode: number, stdout: string): string | undefined {
  const envelope = stdout.trimEnd().split('\n').at(-1) ?? '';

  if (exitCode === 0 && envelope.includes('"ok":true')) {
    return undefined;
  }

  if (envelope.includes('"code":"not-running"')) {
    return undefined;
  }

  return envelope === '' ? `exit code ${String(exitCode)} and no envelope` : envelope;
}
