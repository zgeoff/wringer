import { parseMarkdownBlocks } from './parse-markdown-blocks.ts';

export interface ScriptWarning {
  readonly line: number;
  readonly problem: string;
}

const maxBlockCommands = 8;
const numberedItemPattern = /^\s*\d+[.)]\s+\S/u;

// Where a feature file reads like a test script: a `wringer` block with more commands than a map
// needs, a command that asserts a value with `--expect-data`, and the first item of a numbered
// list. A blank line and a `#` comment count as no command.
export function collectScriptWarnings(text: string): readonly ScriptWarning[] {
  const parsed = parseMarkdownBlocks(text);

  const blocks = parsed.blocks
    .filter((block) => block.language === 'wringer')
    .map((block) => ({
      line: block.line,
      commands: block.lines.filter(
        (entry) => entry.text.trim() !== '' && !entry.text.trim().startsWith('#'),
      ),
    }));

  const long = blocks
    .filter((block) => block.commands.length > maxBlockCommands)
    .map((block) => ({
      line: block.line,
      problem: `The \`wringer\` block holds ${block.commands.length} commands, more than ${maxBlockCommands}. Show how to drive the feature in fewer, and move a fixed run of steps with a result to check after each one to a test.`,
    }));

  const asserted = blocks
    .flatMap((block) => block.commands)
    .filter((entry) => /(?:^|\s)--expect-data(?:[\s=]|$)/u.test(entry.text))
    .map((entry) => ({
      line: entry.line,
      problem:
        'The line checks a value with `--expect-data`. Say in the map what a user sees, and move a check of an exact value to a test.',
    }));

  const numbered = parsed.prose.find((entry) => numberedItemPattern.test(entry.text));

  const listed =
    numbered === undefined
      ? []
      : [
          {
            line: numbered.line,
            problem:
              'The file has a numbered list. Keep it when it says in order how a user reaches something. Move steps with a result to check after each one to a test.',
          },
        ];

  return [...long, ...asserted, ...listed].toSorted((left, right) => left.line - right.line);
}
