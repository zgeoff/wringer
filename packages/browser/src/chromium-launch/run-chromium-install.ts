import { WringerError } from '@wringer/core';
import type { Emit } from '@wringer/core';
import { isMissingBrowserError } from './is-missing-browser-error.ts';

interface LaunchedBrowser {
  readonly close: () => Promise<void>;
}

export interface ChromiumInstallRequest {
  // A user who sets `executablePath` chose the browser, so nothing is installed.
  readonly executablePath: string | undefined;
  readonly launchChromium: () => Promise<LaunchedBrowser>;

  // The install, by the CLI of the playwright-core copy whose launch looks for the build.
  readonly installArgv: readonly string[];
  readonly installCommand: string;
  readonly readBuild: () => Promise<string>;
  readonly signal: AbortSignal;
  readonly emit: Emit;
}

const outputTailChars = 2000;

// The install gets this process's environment, as the run's supervisor does, so both read the same
// `PLAYWRIGHT_BROWSERS_PATH`.
export async function runChromiumInstall(request: ChromiumInstallRequest): Promise<void> {
  if (request.executablePath !== undefined) {
    return;
  }

  const missing = await probeMissingChromium(request);

  if (!missing) {
    return;
  }

  const build = await request.readBuild();

  request.emit('browser-install', { build, command: request.installCommand });

  const [command = 'bun', ...args] = request.installArgv;

  // Bun.spawn reads the environment the process started with unless it is given one, so a value
  // set since then would reach the supervisor and not the install.
  const install = Bun.spawn([command, ...args], {
    env: { ...process.env },
    stdout: 'pipe',
    stderr: 'pipe',
    signal: request.signal,
  });

  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(install.stdout).text(),
    new Response(install.stderr).text(),
    install.exited,
  ]);

  if (exitCode !== 0) {
    const output = `${stdout}\n${stderr}`.trim().slice(-outputTailChars);

    throw new WringerError('environment', {
      message: `The install of ${build} failed with exit code ${exitCode}: ${output}`,
      hint: `Run \`${request.installCommand}\`, then run \`up\` again.`,
    });
  }

  const stillMissing = await probeMissingChromium(request);

  if (stillMissing) {
    throw new WringerError('environment', {
      message: `The install of ${build} finished, but the driver still finds no browser to launch.`,
      hint: `Run \`${request.installCommand}\`, then run \`up\` again.`,
    });
  }
}

// Any other launch failure is left to the run's start, which reports it.
async function probeMissingChromium(request: ChromiumInstallRequest): Promise<boolean> {
  try {
    const browser = await request.launchChromium();

    await browser.close();

    return false;
  } catch (error) {
    return isMissingBrowserError(error);
  }
}
