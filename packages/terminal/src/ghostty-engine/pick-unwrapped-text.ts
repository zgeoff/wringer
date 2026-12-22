interface ScreenShape {
  // Every row the terminal holds, scrollback included.
  readonly totalRows: number;
  readonly rows: number;
  readonly cols: number;
}

// Joins each run of soft-wrapped rows into one line. Each logical line takes as many rows as it
// needs to reach its length. Only the rows from `totalRows - rows` down are the screen, and a line
// that began above them keeps its visible part.
export function pickUnwrappedText(
  wrappedText: string,
  logicalLines: readonly string[],
  shape: ScreenShape,
): string {
  const physicalRows = wrappedText.split('\n');
  const top = Math.max(0, shape.totalRows - shape.rows);
  const lines: string[] = [];
  let next = 0;

  for (const logical of logicalLines) {
    const first = next;
    const lineRows: string[] = [];
    let rest = logical;

    // The formatter trims the spaces that end a row, so a space at a wrap boundary is missing from
    // the row. The logical line still holds it: the spaces between two rows' text, less the blank
    // rows between them and the ones that begin the next row's text, ended this row.
    do {
      const row = physicalRows[next] ?? rest;

      rest = rest.slice(row.length);
      next += 1;

      const trailing = isBlank(rest)
        ? 0
        : countTrailingSpaces(rest, physicalRows, next, shape.cols);

      rest = rest.slice(trailing);

      lineRows.push(row + ' '.repeat(trailing));
    } while (!isBlank(rest) && next < physicalRows.length);

    const visible = lineRows.slice(Math.max(first, top) - first);

    if (visible.length > 0) {
      lines.push(visible.join(''));
    }
  }

  return lines.join('\n');
}

// The formatter trims only plain spaces, so any other blank character, such as a no-break space, is
// text here.
function isBlank(text: string): boolean {
  return countIndent(text) === text.length;
}

function countIndent(text: string): number {
  return text.length - text.replace(/^ +/u, '').length;
}

// The spaces that ended the row before `next`, when `rest` is what its line holds after its text.
function countTrailingSpaces(
  rest: string,
  physicalRows: readonly string[],
  next: number,
  cols: number,
): number {
  let textRow = next;

  while (textRow < physicalRows.length && isBlank(physicalRows[textRow] ?? '')) {
    textRow += 1;
  }

  const blankRows = (textRow - next) * cols;

  return Math.max(0, countIndent(rest) - blankRows - countIndent(physicalRows[textRow] ?? ''));
}
