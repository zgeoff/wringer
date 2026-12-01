// Each playwright-core release launches its own browser build, and with
// `PLAYWRIGHT_BROWSERS_PATH=0` keeps it inside its own folder, so only the CLI of the copy the
// driver loads installs the build it launches.
export function buildInstallCommand(cliPath: string): string {
  return `bun "${cliPath}" install chromium-headless-shell`;
}
