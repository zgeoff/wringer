const builtInLongFlags = new Set(['--help', '--version']);

const groupedShortFlags = /^-[A-Za-z]*[hv][A-Za-z]*$/u;

// gunshi reads `--help=false` as no call for help and runs the command, or prints the usage of a
// group, and it reads `-hh=false` or `-hv=false` the same way. Each flag as typed, with its dashes
// and without its value, when a word before `--` gives one of gunshi's own flags a value.
export function getValuedBuiltInFlags(argv: readonly string[]): readonly string[] {
  const terminator = argv.indexOf('--');
  const words = terminator === -1 ? argv : argv.slice(0, terminator);

  return words.flatMap((word) => {
    const equals = word.indexOf('=');
    const flag = equals === -1 ? '' : word.slice(0, equals);

    return builtInLongFlags.has(flag) || groupedShortFlags.test(flag) ? [flag] : [];
  });
}
