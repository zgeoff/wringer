import { dirname, join } from 'node:path';

export interface PlaywrightCLI {
  // The CLI of the playwright-core copy the driver loads, which installs the build it launches.
  readonly cliPath: string;

  // The list of builds beside it, which names each build's revision and version.
  readonly browsersPath: string;
}

export function resolvePlaywrightCLI(): PlaywrightCLI {
  const folder = dirname(Bun.resolveSync('playwright-core/package.json', import.meta.dir));

  return { cliPath: join(folder, 'cli.js'), browsersPath: join(folder, 'browsers.json') };
}
