import { buildInstallArgv } from './build-install-argv.ts';
import { formatInstallCommand } from './format-install-command.ts';
import { resolvePlaywrightCLI } from './resolve-playwright-cli.ts';

export interface InstallCommand {
  readonly argv: readonly string[];

  // The same command, as a user runs it by hand.
  readonly text: string;
}

// The Bun that runs this process, so the command works with no `bun` on the PATH.
export function resolveInstallCommand(): InstallCommand {
  const argv = buildInstallArgv(process.execPath, resolvePlaywrightCLI().cliPath);

  return { argv, text: formatInstallCommand(argv) };
}
