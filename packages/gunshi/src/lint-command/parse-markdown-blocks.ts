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

// A Markdown file as its fenced code blocks and the lines outside them. A fence that never closes
// runs to the end of the file.
export function parseMarkdownBlocks(text: string): MarkdownBlocks {
  const prose: MarkdownLine[] = [];
  const blocks: FencedBlock[] = [];

  let open: { readonly marker: string; readonly block: FencedBlock; lines: MarkdownLine[] } | null =
    null;

  for (const [index, line] of text.split(/\r?\n/u).entries()) {
    const entry = { line: index + 1, text: line };

    if (open === null) {
      const opened = openingFencePattern.exec(line)?.groups;

      if (opened === undefined) {
        prose.push(entry);
      } else {
        const lines: MarkdownLine[] = [];

        const block = {
          language: (opened['info'] ?? '').trim().split(/\s+/u)[0] ?? '',
          line: entry.line,
          lines,
        };

        blocks.push(block);

        open = { marker: opened['marker'] ?? '```', block, lines };
      }
    } else if (
      closingFencePattern.exec(line)?.groups?.['marker']?.startsWith(open.marker) === true
    ) {
      open = null;
    } else {
      open.lines.push(entry);
    }
  }

  return { prose, blocks };
}
