export type ScreenPattern =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'regex'; readonly source: string };

export interface ScreenMatch {
  readonly row: number;
  readonly col: number;

  // The text that matched: the pattern's text, or the whole match of its regex.
  readonly text: string;
}

// The first match in reading order, with the row and the column of its first character, both from 0.
// The pattern's regex is checked when the command is parsed, so a bad one here matches nothing.
export function findScreenMatch(text: string, pattern: ScreenPattern): ScreenMatch | null {
  const lines = text.split('\n');

  if (pattern.kind === 'text') {
    return findInLines(lines, (line) => {
      const col = line.indexOf(pattern.text);

      return col === -1 ? null : { col, text: pattern.text };
    });
  }

  const regex = new RegExp(pattern.source, 'u');

  return findInLines(lines, (line) => {
    const found = regex.exec(line);

    return found === null ? null : { col: found.index, text: found[0] };
  });
}

interface LineMatch {
  readonly col: number;
  readonly text: string;
}

function findInLines(
  lines: readonly string[],
  locate: (line: string) => LineMatch | null,
): ScreenMatch | null {
  for (const [row, line] of lines.entries()) {
    const found = locate(line);

    if (found !== null) {
      return { row, ...found };
    }
  }

  return null;
}
