import { parseMarkdownBlocks } from './parse-markdown-blocks.ts';
import type { MarkdownLine } from './parse-markdown-blocks.ts';
import { parseShellWords } from './parse-shell-words.ts';
import type { MarkdownFile } from './types.ts';

export interface BlockCommand {
  readonly path: string;
  readonly line: number;
  readonly text: string;

  // The words after the CLI's own words, or null when the line has an unclosed quote.
  readonly argv: readonly string[] | null;
}

// Every line in a fenced code block that calls the CLI, after any `$ ` prompt and environment
// assignments. A line that ends in a backslash, or whose quote stays open, goes on in the next.
// A `wringer` block is left out: each of its lines gets the stricter check of a whole command.
export function collectBlockCommands(
  files: readonly MarkdownFile[],
  cliWords: readonly string[],
): readonly BlockCommand[] {
  return files.flatMap((file) =>
    collectFencedLines(file.text, cliWords).flatMap((fenced) => {
      const command = parseBlockCommand(fenced.text, cliWords);

      return command === null ? [] : [{ path: file.path, line: fenced.line, ...command }];
    }),
  );
}

// Each line of a block that is no `wringer` block, with a line that goes on joined to its start.
function collectFencedLines(text: string, cliWords: readonly string[]): readonly MarkdownLine[] {
  return parseMarkdownBlocks(text)
    .blocks.filter((block) => block.language !== 'wringer')
    .flatMap((block) => collectJoinedLines(block.lines, cliWords));
}

function collectJoinedLines(
  lines: readonly MarkdownLine[],
  cliWords: readonly string[],
): readonly MarkdownLine[] {
  const joined: MarkdownLine[] = [];
  let pending: MarkdownLine | null = null;

  for (const entry of lines) {
    // An apostrophe in a value, such as `--name O'Brien`, leaves a quote open; the next CLI line
    // starts a new command, so the open line ends there and fails as unclosed.
    if (
      pending !== null &&
      hasOpenQuote(pending.text, cliWords) &&
      isCLILine(entry.text, cliWords)
    ) {
      joined.push(pending);

      pending = null;
    }

    const next: MarkdownLine = pending === null ? entry : joinLine(pending, entry.text, cliWords);

    if (next.text.endsWith('\\') || hasOpenQuote(next.text, cliWords)) {
      pending = next;
    } else {
      pending = null;

      joined.push(next);
    }
  }

  // The end of the block ends a continued line.
  return pending === null ? joined : [...joined, toFinishedLine(pending)];
}

function hasOpenQuote(text: string, cliWords: readonly string[]): boolean {
  return isCLILine(text, cliWords) && parseShellWords(stripPrompt(text)) === null;
}

// An assignment's value may hold quoted spaces, as in `NOTE='two words' bun verify up`.
const leadingAssignmentsPattern = /^(?:[A-Za-z_]\w*=(?:'[^']*'|"(?:[^"\\]|\\.)*"|[^\s'"])*\s+)*/u;

// A line that calls the CLI, after any prompt and environment assignments. Prose in a code block
// with an apostrophe, such as "Don't run bun verify up twice", is not one.
function isCLILine(text: string, cliWords: readonly string[]): boolean {
  const command = stripPrompt(text).replace(leadingAssignmentsPattern, '');
  const prefix = cliWords.join(' ');

  return command === prefix || command.startsWith(`${prefix} `);
}

function stripPrompt(text: string): string {
  return text.trim().replace(/^\$\s+/u, '');
}

// Outside quotes the shell drops a backslash and its newline, so the next line goes on in the same
// word; inside a quote it keeps the newline as part of the word.
function joinLine(pending: MarkdownLine, line: string, cliWords: readonly string[]): MarkdownLine {
  return hasOpenQuote(pending.text, cliWords)
    ? { line: pending.line, text: `${pending.text}\n${line}` }
    : { line: pending.line, text: `${pending.text.slice(0, -1)}${line}` };
}

// The last backslash of a block's last line escapes nothing.
function toFinishedLine(pending: MarkdownLine): MarkdownLine {
  return pending.text.endsWith('\\')
    ? { line: pending.line, text: pending.text.slice(0, -1) }
    : pending;
}

const assignmentPattern = /^[A-Za-z_]\w*=/u;

function parseBlockCommand(
  text: string,
  cliWords: readonly string[],
): Pick<BlockCommand, 'text' | 'argv'> | null {
  const trimmed = stripPrompt(text);
  const words = parseShellWords(trimmed);

  if (words === null) {
    return isCLILine(trimmed, cliWords) ? { text: trimmed, argv: null } : null;
  }

  const start = words.findIndex((word) => !assignmentPattern.test(word));

  if (start === -1 || !cliWords.every((word, index) => words[start + index] === word)) {
    return null;
  }

  return { text: trimmed, argv: words.slice(start + cliWords.length) };
}
