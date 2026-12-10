import { parseMarkdownBlocks } from './parse-markdown-blocks.ts';
import { parseShellWords } from './parse-shell-words.ts';

export interface ScriptWarning {
  readonly line: number;
  readonly problem: string;
}

const maxBlockLines = 8;
const numberedItemPattern = /^\s*\d+[.)]\s+\S/u;

// Where a feature file reads like a test script: a `wringer` block with more lines than a map
// needs, `--expect-data` on a line that passes none of `waitFlags`, such as `--wait-ms`, and the
// first item of a numbered list. A blank line and a `#` comment count as lines of their block.
export function collectScriptWarnings(
  text: string,
  waitFlags: readonly string[],
): readonly ScriptWarning[] {
  const parsed = parseMarkdownBlocks(text);
  const blocks = parsed.blocks.filter((block) => block.language === 'wringer');

  const long = blocks
    .filter((block) => block.lines.length > maxBlockLines)
    .map((block) => ({
      line: block.line,
      problem: `The \`wringer\` block holds ${block.lines.length} lines, more than ${maxBlockLines}. Show how to drive the feature in fewer, and move a fixed run of steps with a result to check after each one to a test.`,
    }));

  const asserted = blocks
    .flatMap((block) => block.lines)
    .filter((entry) => hasFlag(entry.text, ['--expect-data']) && !hasFlag(entry.text, waitFlags))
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

// A flag as the CLI reads it, after the shell takes the quotes off: `'--expect-data={}'` is the
// flag, and the same text inside a longer quoted value is not. A `#` comment holds no flag, and
// each word after `--` is a positional value.
function hasFlag(line: string, flags: readonly string[]): boolean {
  const words = parseShellWords(line) ?? line.trim().split(/\s+/u);
  const end = words.indexOf('--');

  return (end === -1 ? words : words.slice(0, end)).some((word) =>
    flags.some((flag) => word === flag || word.startsWith(`${flag}=`)),
  );
}
