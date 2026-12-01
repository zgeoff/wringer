import type { DriverInstallContext } from '@wringer/core';
import { chromium } from 'playwright-core';
import { readHeadlessShellBuild } from './read-headless-shell-build.ts';
import { resolveInstallCommand } from './resolve-install-command.ts';
import { resolvePlaywrightCLI } from './resolve-playwright-cli.ts';
import { runChromiumInstall } from './run-chromium-install.ts';

// The CLI, the build list and the launch all come from the one playwright-core copy the driver
// loads, so the install puts in place the build that launch looks for.
export function runBrowserInstall(
  executablePath: string | undefined,
  ctx: DriverInstallContext,
): Promise<void> {
  const cli = resolvePlaywrightCLI();
  const install = resolveInstallCommand();

  return runChromiumInstall({
    executablePath,
    launchChromium: () => chromium.launch({ headless: true }),
    installArgv: install.argv,
    installCommand: install.text,
    readBuild: () => readHeadlessShellBuild(cli.browsersPath),
    signal: ctx.signal,
    emit: ctx.emit,
  });
}
