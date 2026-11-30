// Escapes of glob characters only: Bun reads another escape, such as `\t`, as a control character.
const escapedCharacter = /\\(?<character>[\\*?[\]{}()!+@|])/gu;
const specialCharacter = /[\\*?[\]{}()!+@|]/u;

// Matches as `isGlobMatch` does. A feature's entries add one escaped glob per file they reach,
// thousands in a large repo, so a glob that names one path becomes a set lookup.
export function makeGlobMatch(globs: readonly string[]): (path: string) => boolean {
  const literals = new Set<string>();

  const matchers: Bun.Glob[] = [];

  for (const glob of globs) {
    if (specialCharacter.test(glob.replaceAll(escapedCharacter, ''))) {
      matchers.push(new Bun.Glob(glob));
    } else {
      literals.add(glob.replaceAll(escapedCharacter, '$<character>'));
    }
  }

  return (path) => literals.has(path) || matchers.some((matcher) => matcher.match(path));
}
