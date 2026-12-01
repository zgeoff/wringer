// The command a user runs by hand: each argument that a shell would split or expand is quoted.
export function formatInstallCommand(argv: readonly string[]): string {
  return argv.map((arg) => (/^[\w./=-]+$/u.test(arg) ? arg : `"${arg}"`)).join(' ');
}
