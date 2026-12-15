const builtInLongFlags = new Set(['--help', '--version']);

// A group of short flags that holds `h` or `v`. No command declares a short flag, so the other
// letters of a group are not flags of the command.
const shortGroupWithBuiltIn = /^-[^-].*$/u;
const builtInLetter = /[hv]/u;
const onlyBuiltInLetters = /^-[hv]+$/u;

// gunshi reads `--help=false`, `-hh=false`, `-hh-false` and `-h0=false` as no call for help, and
// runs the command. Each such flag as typed, with its dashes, before the `--` word.
export function getValuedBuiltInFlags(argv: readonly string[]): readonly string[] {
  const terminator = argv.indexOf('--');
  const words = terminator === -1 ? argv : argv.slice(0, terminator);

  return words.flatMap((word) => {
    const equals = word.indexOf('=');
    const flag = equals === -1 ? word : word.slice(0, equals);

    if (builtInLongFlags.has(flag)) {
      return equals === -1 ? [] : [flag];
    }

    const group = shortGroupWithBuiltIn.test(flag) && builtInLetter.test(flag);

    return group && (equals !== -1 || !onlyBuiltInLetters.test(flag)) ? [flag] : [];
  });
}
