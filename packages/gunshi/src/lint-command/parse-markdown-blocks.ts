export interface MarkdownLine {
  readonly line: number;
  readonly text: string;
}

interface FencedBlock {
  // The first word of the opening fence's info string, such as `bash`, or '' when it has none.
  readonly language: string;

  // The line of the opening fence.
  readonly line: number;
  readonly lines: readonly MarkdownLine[];
}

export interface MarkdownBlocks {
  // Each line outside a fenced code block.
  readonly prose: readonly MarkdownLine[];
  readonly blocks: readonly FencedBlock[];
}

const openingFencePattern = /^\s*(?<marker>`{3,}|~{3,})\s*(?<info>.*)$/u;

// A closing fence holds no info string, so "```ts" inside a block is a line of the block.
const closingFencePattern = /^\s*(?<marker>`{3,}|~{3,})\s*$/u;
const quoteMarkerPattern = /^(?: {0,3}> ?)+/u;

interface OpenBlock {
  readonly marker: string;
  readonly isQuoted: boolean;
  readonly lines: MarkdownLine[];
}

// A Markdown file as its fenced code blocks and the lines outside them. A fence that never closes
// runs to the end of the file. A fence inside a block quote opens a block too: each of its lines
// loses the quote's `>` markers, and the block ends where the quote does.
export function parseMarkdownBlocks(text: string): MarkdownBlocks {
  const prose: MarkdownLine[] = [];
  const blocks: FencedBlock[] = [];
  let open: OpenBlock | null = null;

  for (const [index, line] of text.split(/\r?\n/u).entries()) {
    const quoteMarker = quoteMarkerPattern.exec(line)?.[0] ?? '';
    const unquoted = line.slice(quoteMarker.length);

    if (open?.isQuoted === true && quoteMarker === '') {
      open = null;
    }

    if (open === null) {
      const opened = openingFencePattern.exec(unquoted)?.groups;

      if (opened === undefined) {
        prose.push({ line: index + 1, text: line });
      } else {
        const lines: MarkdownLine[] = [];

        blocks.push({
          language: (opened['info'] ?? '').trim().split(/\s+/u)[0] ?? '',
          line: index + 1,
          lines,
        });

        open = { marker: opened['marker'] ?? '```', isQuoted: quoteMarker !== '', lines };
      }
    } else {
      const content = open.isQuoted ? unquoted : line;

      if (closingFencePattern.exec(content)?.groups?.['marker']?.startsWith(open.marker) === true) {
        open = null;
      } else {
        open.lines.push({ line: index + 1, text: content });
      }
    }
  }

  return { prose, blocks };
}
