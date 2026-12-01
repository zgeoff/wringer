import { dirname, join } from 'node:path';

// Each playwright-core release launches its own browser build, and with
// `PLAYWRIGHT_BROWSERS_PATH=0` keeps it inside its own folder, so only the CLI of the copy the
// driver loads installs the build it launches.
export function resolveInstallCommand(): string {
  const packagePath = Bun.resolveSync('playwright-core/package.json', import.meta.dir);

  return `bun "${join(dirname(packagePath), 'cli.js')}" install chromium-headless-shell`;
}
