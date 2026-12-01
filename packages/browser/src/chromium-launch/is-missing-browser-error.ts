// playwright-core reports a browser build that was never installed with this text, whatever the
// platform.
const missingBrowserText = "Executable doesn't exist";

export function isMissingBrowserError(error: unknown): boolean {
  return error instanceof Error && error.message.includes(missingBrowserText);
}
