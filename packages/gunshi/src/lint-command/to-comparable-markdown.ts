// The Markdown text without what a formatter changes: line endings, runs of spaces, blank lines at
// each end, and table padding. A table row's cells are trimmed, and the delimiter row's cells are
// cut to three dashes. An escaped pipe stays inside its cell.
export function toComparableMarkdown(text: string): string {
  const lines = text.replaceAll('\r\n', '\n').split('\n');

  return lines
    .map((line, index) => {
      if (!isTableRow(line)) {
        return line.trimEnd().replaceAll(/(?<=\S)[ \t]+/gu, ' ');
      }

      const isDelimiter = isTableRow(lines[index - 1]) && !isTableRow(lines[index - 2]);

      return line
        .trim()
        .split(/(?<!\\)\|/u)
        .map((cell) => toComparableCell(cell, isDelimiter))
        .join('|');
    })
    .join('\n')
    .replaceAll(/^\n+|\n+$/gu, '');
}

// Four spaces of indent make a code block, so a row indented that far is no table row.
function isTableRow(line: string | undefined): boolean {
  return /^ {0,3}\|/u.test(line ?? '');
}

function toComparableCell(cell: string, isDelimiter: boolean): string {
  const trimmed = cell.trim().replaceAll(/[ \t]+/gu, ' ');

  return isDelimiter ? trimmed.replace(/^:?-+:?$/u, '---') : trimmed;
}
