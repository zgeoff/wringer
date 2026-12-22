// What `down` printed when it left the run alive, and undefined when the run is stopped: `down`
// passed, or it found no run to stop. A null exit code means a signal ended it, which fails
// whatever it printed first.
export function findShutdownFailure(exitCode: number | null, stdout: string): string | undefined {
  const envelope = stdout.trimEnd().split('\n').at(-1) ?? '';

  if (exitCode === null) {
    return envelope === ''
      ? 'a signal ended it, with no envelope'
      : `a signal ended it, after it printed ${envelope}`;
  }

  if (exitCode === 0 && envelope.includes('"ok":true')) {
    return undefined;
  }

  if (envelope.includes('"code":"not-running"')) {
    return undefined;
  }

  return envelope === '' ? `exit code ${String(exitCode)} and no envelope` : envelope;
}
