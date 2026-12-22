export function formatStartCrash(runID: string, crashReason: string | null): string {
  const message = `Run ${runID} stopped while it started: ${crashReason ?? 'it ended'}`;

  return message.endsWith('.') ? message : `${message}.`;
}
