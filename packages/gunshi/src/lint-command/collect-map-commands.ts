import { findShellSyntax } from './find-shell-syntax.ts';
import { parseMarkdownBlocks } from './parse-markdown-blocks.ts';
import { parseShellWords } from './parse-shell-words.ts';
import type { MarkdownFile } from './types.ts';

export type MapCommand = {
  readonly path: string;
  readonly line: number;
  readonly text: string;
} & (
  | { readonly ok: true; readonly argv: readonly string[] }
  | { readonly ok: false; readonly problem: string }
);

// Every line of a `wringer` code block, but for a blank line and a `#` comment. A line is ok when
// it is one whole call of the CLI and nothing more, such as `bun verify up` under the words
// `['bun', 'verify']`, and then gives the words after the CLI's own.
export function collectMapCommands(
  files: readonly MarkdownFile[],
  cliWords: readonly string[],
): readonly MapCommand[] {
  return files.flatMap((file) => {
    const lines = parseMarkdownBlocks(file.text)
      .blocks.filter((block) => block.language === 'wringer')
      .flatMap((block) => block.lines);

    return lines.flatMap((entry): MapCommand[] => {
      const text = entry.text.trim();

      return text === '' || text.startsWith('#')
        ? []
        : [{ path: file.path, line: entry.line, text, ...parseMapCommand(text, cliWords) }];
    });
  });
}

type ParsedMapCommand =
  | { readonly ok: true; readonly argv: readonly string[] }
  | { readonly ok: false; readonly problem: string };

const assignmentPattern = /^[A-Za-z_]\w*=/u;

function parseMapCommand(text: string, cliWords: readonly string[]): ParsedMapCommand {
  const cli = cliWords.join(' ');
  const advice = `Write each line of a \`wringer\` block as one whole \`${cli}\` command, and move a check that needs the shell to a test.`;
  const syntax = findShellSyntax(text);

  if (syntax !== null) {
    return { ok: false, problem: `The line holds ${syntax}. ${advice}` };
  }

  const words = parseShellWords(text) ?? [];

  if (assignmentPattern.test(words[0] ?? '')) {
    return { ok: false, problem: `The line sets a variable. ${advice}` };
  }

  if (!cliWords.every((word, index) => words[index] === word)) {
    return { ok: false, problem: `The line does not start with \`${cli}\`. ${advice}` };
  }

  return { ok: true, argv: words.slice(cliWords.length) };
}
