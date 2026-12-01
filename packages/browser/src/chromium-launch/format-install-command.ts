// The command a user runs by hand. Single quotes keep an argument whole and unexpanded, so a
// path that holds `$` or a space reads back as itself.
export function formatInstallCommand(argv: readonly string[]): string {
  return argv
    .map((arg) => (/^[\w./=-]+$/u.test(arg) ? arg : `'${arg.replaceAll("'", String.raw`'\''`)}'`))
    .join(' ');
}
