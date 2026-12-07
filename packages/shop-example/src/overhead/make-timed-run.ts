// A run that fails still reports its time, so a failed command's overhead is never its whole wall
// time.
export function makeTimedRun<Args extends readonly unknown[], Result>(
  run: (...args: Args) => Promise<Result>,
  onDriverTime: (elapsedMs: number) => void,
): (...args: Args) => Promise<Result> {
  return async (...args) => {
    const startedMs = performance.now();

    try {
      return await run(...args);
    } finally {
      onDriverTime(performance.now() - startedMs);
    }
  };
}
