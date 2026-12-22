import type { ScreenEngine } from '../screen-engine.ts';

export type ScreenPattern =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'regex'; readonly source: string };

export interface ScreenMatch {
  readonly row: number;

  // The screen column, so a wide character before the match counts as two.
  readonly col: number;

  // The text that matched: the pattern's text, or the whole match of its regex.
  readonly text: string;
}

// The first match in reading order, with the row and the column of its first character, both from 0.
// The pattern's regex is checked when the command is parsed, so a bad one here matches nothing.
export function findScreenMatch(
  screen: Pick<ScreenEngine, 'text' | 'rowCells'>,
  pattern: ScreenPattern,
): ScreenMatch | null {
  const found = findInLines(screen.text().split('\n'), makeLocator(pattern));

  return found === null
    ? null
    : {
        row: found.row,
        col: pickColumn(screen.rowCells(found.row), found.index),
        text: found.text,
      };
}

interface LineMatch {
  // Where the match starts in the line's text.
  readonly index: number;
  readonly text: string;
}

type Locator = (line: string) => LineMatch | null;

function findInLines(
  lines: readonly string[],
  locate: Locator,
): (LineMatch & { readonly row: number }) | null {
  for (const [row, line] of lines.entries()) {
    const found = locate(line);

    if (found !== null) {
      return { row, ...found };
    }
  }

  return null;
}

function makeLocator(pattern: ScreenPattern): Locator {
  if (pattern.kind === 'text') {
    return (line) => {
      const index = line.indexOf(pattern.text);

      return index === -1 ? null : { index, text: pattern.text };
    };
  }

  const regex = new RegExp(pattern.source, 'u');

  return (line) => {
    const found = regex.exec(line);

    return found === null ? null : { index: found.index, text: found[0] };
  };
}

// The column whose text holds the character at `index` of the row's text.
function pickColumn(cells: readonly string[], index: number): number {
  let end = 0;

  const col = cells.findIndex((cell) => {
    end += cell.length;

    return end > index;
  });

  return col === -1 ? cells.length : col;
}
