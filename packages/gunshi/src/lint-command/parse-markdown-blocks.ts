export interface MarkdownLine {
  readonly line: number;
  readonly text: string;
}

interface FencedBlock {
  // The first word of the opening fence's info string, such as `bash`, or '' when it has none.
  readonly language: string;

  // The line of the opening fence.
  readonly line: number;

  // Whether anything stands before the opening fence on its line: spaces, a `>` or a list marker.
  readonly isNested: boolean;
  readonly lines: readonly MarkdownLine[];
}

export interface MarkdownBlocks {
  // Each line outside a fenced code block.
  readonly prose: readonly MarkdownLine[];
  readonly blocks: readonly FencedBlock[];
}

const openingFencePattern =
  /^(?<before>(?:\s|>|[-*+]\s|\d{1,9}[.)]\s)*)(?<marker>`{3,}|~{3,})\s*(?<info>.*)$/u;

// A closing fence holds no info string, so "```ts" inside a block is a line of the block.
const closingFencePattern = /^\s*(?<marker>`{3,}|~{3,})\s*$/u;
const quotedClosingFencePattern = /^[\s>]*(?<marker>`{3,}|~{3,})\s*$/u;
const quotedLinePattern = /^\s*>/u;

interface OpenBlock {
  readonly marker: string;
  readonly isQuoted: boolean;
  readonly lines: MarkdownLine[];
}

// A Markdown file as its fenced code blocks and the lines outside them. A block runs to its closing
// fence, or to the end of the file. A block whose fence stands after a `>` ends at the first line
// without one too. A block inside a list or a block quote keeps each line as the file holds it.
export function parseMarkdownBlocks(text: string): MarkdownBlocks {
  const prose: MarkdownLine[] = [];
  const blocks: FencedBlock[] = [];
  let open: OpenBlock | null = null;

  for (const [index, line] of text.split(/\r?\n/u).entries()) {
    if (open?.isQuoted === true && !quotedLinePattern.test(line)) {
      open = null;
    }

    if (open !== null) {
      const closing = open.isQuoted ? quotedClosingFencePattern : closingFencePattern;

      if (closing.exec(line)?.groups?.['marker']?.startsWith(open.marker) === true) {
        open = null;
      } else {
        open.lines.push({ line: index + 1, text: line });
      }

      continue;
    }

    const opened = openingFencePattern.exec(line)?.groups;

    if (opened === undefined) {
      prose.push({ line: index + 1, text: line });
    } else {
      const lines: MarkdownLine[] = [];

      blocks.push({
        language: (opened['info'] ?? '').trim().split(/\s+/u)[0] ?? '',
        line: index + 1,
        isNested: opened['before'] !== '',
        lines,
      });

      open = {
        marker: opened['marker'] ?? '```',
        isQuoted: (opened['before'] ?? '').includes('>'),
        lines,
      };
    }
  }

  return { prose, blocks };
}
