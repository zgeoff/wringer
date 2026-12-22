// What `down` printed when it left the run alive, and undefined when the run is stopped: `down`
// passed, or it found no run to stop. A null exit code means a signal ended it.
export function findShutdownFailure(exitCode: number | null, stdout: string): string | undefined {
  const envelope = stdout.trimEnd().split('\n').at(-1) ?? '';

  if (exitCode === 0 && envelope.includes('"ok":true')) {
    return undefined;
  }

  if (exitCode !== null && envelope.includes('"code":"not-running"')) {
    return undefined;
  }

  if (envelope !== '') {
    return envelope;
  }

  return exitCode === null
    ? 'a signal ended it, with no envelope'
    : `exit code ${String(exitCode)} and no envelope`;
}
