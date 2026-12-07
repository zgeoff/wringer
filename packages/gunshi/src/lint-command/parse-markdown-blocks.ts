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

// What holds a fenced block: the count of block quotes around it, and the column that each of its
// lines reaches, which is where the text of its list item starts, or 0 outside a list.
interface Container {
  readonly quoteDepth: number;
  readonly indent: number;
}

interface OpenBlock {
  readonly marker: string;
  readonly container: Container;
  readonly lines: MarkdownLine[];
}

const tabWidth = 4;

// A Markdown file as its fenced code blocks and the lines outside them. A block runs to its closing
// fence, to the end of the block quote or the list item that holds its fence, or to the end of the
// file. Each line of a block in a quote loses the `>` markers of that quote.
export function parseMarkdownBlocks(text: string): MarkdownBlocks {
  const prose: MarkdownLine[] = [];
  const blocks: FencedBlock[] = [];
  let open: OpenBlock | null = null;
  let items: readonly number[] = [];
  let quoteDepth = 0;

  for (const [index, line] of text.split(/\r?\n/u).entries()) {
    const content = open === null ? null : findBlockLine(line, open.container);

    if (open !== null && content !== null) {
      if (closingFencePattern.exec(content)?.groups?.['marker']?.startsWith(open.marker) === true) {
        open = null;
      } else {
        open.lines.push({ line: index + 1, text: content });
      }
    } else {
      const found = collectContainers(line);
      const indent = measureIndent(found.unquoted);

      // A list item ends at a line that stands left of its text, and at the end of its quote.
      const outer = found.quoteDepth === quoteDepth ? items.filter((item) => item <= indent) : [];

      items = found.unquoted.trim() === '' ? items : [...outer, ...found.items];
      quoteDepth = found.quoteDepth;

      const opened = openingFencePattern.exec(found.rest)?.groups;

      if (opened === undefined) {
        open = null;

        prose.push({ line: index + 1, text: line });
      } else {
        const lines: MarkdownLine[] = [];

        blocks.push({
          language: (opened['info'] ?? '').trim().split(/\s+/u)[0] ?? '',
          line: index + 1,
          lines,
        });

        const item = items.at(-1) ?? 0;

        // Markdown reads a fence four columns right of its container as a line of an indented code
        // block, which ends at the first line left of that column.
        const isIndentedCode = found.items.length === 0 && indent >= item + tabWidth;

        open = {
          marker: opened['marker'] ?? '```',
          container: {
            quoteDepth: found.quoteDepth,
            indent: isIndentedCode ? item + tabWidth : item,
          },
          lines,
        };
      }
    }
  }

  return { prose, blocks };
}

// The line as a line of a block in the container, or null for a line outside the container.
function findBlockLine(line: string, container: Container): string | null {
  const quoted = splitQuoteMarkers(line, container.quoteDepth);

  if (quoted.depth < container.quoteDepth) {
    return null;
  }

  const content = container.quoteDepth === 0 ? line : quoted.rest;

  // The indent of the list item stands before the `>` markers when the item holds the quote, and
  // after them when the quote holds the item.
  const indent = Math.max(measureIndent(line), measureIndent(content));
  const isOutside = content.trim() !== '' && indent < container.indent;

  return isOutside ? null : content;
}

const quoteMarkerPattern = /^\s*> ?/u;

interface QuotedLine {
  readonly depth: number;
  readonly rest: string;
}

// The line without its first `>` markers, up to the limit, and the count of markers it lost.
function splitQuoteMarkers(line: string, limit: number): QuotedLine {
  let depth = 0;
  let rest = line;

  while (depth < limit) {
    const marker = quoteMarkerPattern.exec(rest)?.[0];

    if (marker === undefined) {
      break;
    }

    rest = rest.slice(marker.length);
    depth += 1;
  }

  return { depth, rest };
}

// The count of columns before the line's first character that is no space, with a tab as four.
function measureIndent(text: string): number {
  const spacing = /^[ \t]*/u.exec(text)?.[0] ?? '';

  return spacing.replaceAll('\t', ' '.repeat(tabWidth)).length;
}

const listMarkerPattern = /^\s*(?:[-*+]|\d{1,9}[.)])(?: +|\t|$)/u;

interface ContainedLine {
  readonly quoteDepth: number;

  // The line without its first run of `>` markers.
  readonly unquoted: string;

  // The column where the text of each list item that the line opens starts, outermost first.
  readonly items: readonly number[];

  // The line after each `>` marker and list marker it starts with, which a fence can open.
  readonly rest: string;
}

function collectContainers(line: string): ContainedLine {
  const outer = splitQuoteMarkers(line, Number.POSITIVE_INFINITY);
  const items: number[] = [];
  let quoteDepth = outer.depth;
  let rest = outer.rest;
  let column = 0;

  for (;;) {
    const marker = listMarkerPattern.exec(rest)?.[0];

    if (marker === undefined) {
      break;
    }

    const inner = splitQuoteMarkers(rest.slice(marker.length), Number.POSITIVE_INFINITY);

    column += marker.replaceAll('\t', ' '.repeat(tabWidth)).length;

    items.push(column);

    quoteDepth += inner.depth;
    rest = inner.rest;
  }

  return { quoteDepth, unquoted: outer.rest, items, rest };
}
