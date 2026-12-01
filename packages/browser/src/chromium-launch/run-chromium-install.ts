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

  const result = await runInstall(request.installArgv, request.signal);

  const retryHint = `Run \`${request.installCommand}\`, then start the run again.`;

  if (result.kind === 'unstarted') {
    throw new WringerError('environment', {
      message: `The install of ${build} could not start: ${result.reason}`,
      hint: retryHint,
    });
  }

  if (result.exitCode !== 0) {
    throw new WringerError('environment', {
      message: `The install of ${build} failed with exit code ${String(result.exitCode)}: ${result.output}`,
      hint: retryHint,
    });
  }

  const stillMissing = await probeMissingChromium(request);

  if (stillMissing) {
    throw new WringerError('environment', {
      message: `The install of ${build} finished, but the driver still finds no browser to launch.`,
      hint: retryHint,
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

const streamTailChars = 1000;

// A cancelled install gets this long to stop its download before it is killed.
const stopGraceMs = 2000;

type InstallResult =
  | { readonly kind: 'unstarted'; readonly reason: string }
  | { readonly kind: 'exited'; readonly exitCode: number | null; readonly output: string };

// The command's work waits for the install to exit, so a cancelled one never outlives it.
async function runInstall(argv: readonly string[], signal: AbortSignal): Promise<InstallResult> {
  const [command = 'bun', ...args] = argv;

  signal.throwIfAborted();

  let install: Bun.Subprocess<'ignore', 'pipe', 'pipe'>;

  try {
    // Bun.spawn reads the environment the process started with unless it is given one, so a
    // value set since then would reach the supervisor and not the install.
    install = Bun.spawn([command, ...args], {
      env: { ...process.env },
      stdin: 'ignore',
      stdout: 'pipe',
      stderr: 'pipe',
    });
  } catch (error) {
    return { kind: 'unstarted', reason: error instanceof Error ? error.message : String(error) };
  }

  const stop = () => {
    install.kill('SIGTERM');

    setTimeout(() => {
      install.kill('SIGKILL');
    }, stopGraceMs).unref();
  };

  signal.addEventListener('abort', stop, { once: true });

  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(install.stdout).text(),
    new Response(install.stderr).text(),
    install.exited,
  ]).finally(() => {
    signal.removeEventListener('abort', stop);
  });

  signal.throwIfAborted();

  // Each stream keeps its own tail, so a long one never pushes the other's cause out.
  const output = [stdout, stderr]
    .map((text) => text.trim().slice(-streamTailChars))
    .filter((text) => text !== '')
    .join('\n');

  return { kind: 'exited', exitCode, output };
}
