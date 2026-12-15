// The leading words of the line that begin a command path of the registry, such as `action` and
// `greet` for `action greet --name Ines`. A flag or a word that names no command ends the path.
export function pickLeadingCommandPath(
  argv: readonly string[],
  commandPaths: Iterable<string>,
): readonly string[] {
  const prefixes = new Set<string>();

  for (const path of commandPaths) {
    const words = path.split(' ');

    for (let length = 1; length <= words.length; length += 1) {
      prefixes.add(words.slice(0, length).join(' '));
    }
  }

  const leading: string[] = [];

  for (const word of argv) {
    if (!prefixes.has([...leading, word].join(' '))) {
      break;
    }

    leading.push(word);
  }

  return leading;
}
