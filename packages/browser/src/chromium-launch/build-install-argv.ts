// Only the CLI of the playwright-core copy the driver loads installs the build its launch looks
// for. `--force` replaces a build marked complete whose executable is gone, which a plain install
// skips.
export function buildInstallArgv(bunPath: string, cliPath: string): readonly string[] {
  return [bunPath, cliPath, 'install', '--force', 'chromium-headless-shell'];
}
