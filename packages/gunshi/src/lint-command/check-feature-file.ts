import { parseMarkdownBlocks } from './parse-markdown-blocks.ts';
import type { MarkdownLine } from './parse-markdown-blocks.ts';

export interface FeatureFileProblem {
  readonly line: number;
  readonly problem: string;
}

const shellLanguages = new Set(['bash', 'sh', 'shell', 'zsh']);

// Why a feature file is not a map: its one `#` title differs from the feature's name, it has no
// opening paragraph as the first block under the title, its `##` sections are not the four of a
// map in their order, or it holds a shell code block.
export function checkFeatureFile(text: string, name: string): readonly FeatureFileProblem[] {
  const parsed = parseMarkdownBlocks(text);
  const titles = collectHeadings(parsed.prose, 1);
  const sections = collectHeadings(parsed.prose, 2);
  const [title, ...moreTitles] = titles;

  const hasOpening =
    title !== undefined &&
    hasOpeningParagraph(
      parsed.prose.filter((entry) => entry.line > title.lastLine),
      parsed.blocks.map((block) => block.line).filter((line) => line > title.lastLine),
    );

  return [
    ...(title === undefined
      ? [{ line: 1, problem: `The file has no title. Start it with \`# ${name}\`.` }]
      : []),
    ...(title !== undefined && title.text !== name
      ? [
          {
            line: title.line,
            problem: `The title is \`${title.text}\`, and it must be the feature's name, \`${name}\`.`,
          },
        ]
      : []),
    ...moreTitles.map((extra) => ({
      line: extra.line,
      problem: `The file has a second \`#\` title, \`${extra.text}\`. Keep one title, the feature's name.`,
    })),
    ...(title !== undefined && !hasOpening
      ? [
          {
            line: title.line,
            problem:
              'The file has no opening paragraph. Say in a paragraph under the title what the feature does for a user.',
          },
        ]
      : []),
    ...collectSectionProblems(sections),
    ...parsed.blocks
      .filter((block) => shellLanguages.has(block.language))
      .map((block) => ({
        line: block.line,
        problem: `A feature file holds no \`${block.language}\` block. Move each command to a \`wringer\` block, one whole command to a line, and move an exact check to a test.`,
      })),
  ];
}

interface Heading extends MarkdownLine {
  // The line of the underline, for a heading written as text over a line of `=` or `-`.
  readonly lastLine: number;
}

const underlinePattern = /^ {0,3}(?:=+|-+)\s*$/u;

function collectHeadings(prose: readonly MarkdownLine[], level: number): readonly Heading[] {
  // Markdown reads a heading with up to three spaces before it, and drops a closing run of `#`.
  const pattern = new RegExp(
    String.raw`^ {0,3}#{${level}}(?:\s+(?<title>.*?))?(?:\s+#+)?\s*$`,
    'u',
  );

  const underline = level === 1 ? '=' : '-';

  return prose.flatMap((entry, index): Heading[] => {
    const found = pattern.exec(entry.text);

    if (found !== null) {
      return [{ line: entry.line, text: found.groups?.['title'] ?? '', lastLine: entry.line }];
    }

    // Markdown reads a line of text over a line of `=` or `-` as a heading too.
    const next = prose[index + 1];

    const isUnderlined =
      next?.line === entry.line + 1 &&
      underlinePattern.test(next.text) &&
      next.text.trim().startsWith(underline) &&
      isParagraphLine(entry.text);

    return isUnderlined ? [{ line: entry.line, text: entry.text.trim(), lastLine: next.line }] : [];
  });
}

// Markdown reads four spaces or a tab before a line as a code block.
const indentedCodePattern = /^(?: {0,3}\t| {4})/u;

// How a line starts that opens a list, a block quote, a heading or a rule.
const otherBlockPattern =
  /^\s*(?:[-*+](?:\s|$)|\d{1,9}[.)](?:\s|$)|>|#{1,6}(?:\s|$)|(?:[-*_]\s*){3,}$)/u;

const htmlBlockNames =
  'address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|nav|noframes|ol|optgroup|option|p|param|pre|script|search|section|style|summary|table|tbody|td|textarea|tfoot|th|thead|title|tr|track|ul';

// How a line starts that opens a block of HTML: a comment or a declaration, a tag that HTML lays
// out as a block, or any one tag that fills the line.
const htmlBlockPattern = new RegExp(
  String.raw`^ {0,3}<(?:[!?]|/?(?:${htmlBlockNames})(?:\s|/?>|$)|/?[a-z][\w-]*(?:\s[^>]*)?/?>\s*$)`,
  'iu',
);

function isParagraphLine(text: string): boolean {
  return (
    text.trim() !== '' &&
    !indentedCodePattern.test(text) &&
    !otherBlockPattern.test(text) &&
    !htmlBlockPattern.test(text)
  );
}

// A link's definition, such as `[tea]: https://example.com`, which Markdown shows nowhere.
const linkDefinitionPattern = /^ {0,3}\[[^\]]+\]:\s*\S/u;

// A row of dashes between pipes under a line makes that line the head of a table.
const tableRulePattern = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/u;

// Whether the first block under the title is a paragraph. The lines are those under the title that
// stand outside a code block, and `blockLines` holds the line of each code block under it.
function hasOpeningParagraph(
  prose: readonly MarkdownLine[],
  blockLines: readonly number[],
): boolean {
  const start = prose.findIndex(
    (entry) => entry.text.trim() !== '' && !linkDefinitionPattern.test(entry.text),
  );

  const opening = prose[start];

  if (
    opening === undefined ||
    !isParagraphLine(opening.text) ||
    blockLines.some((line) => line < opening.line)
  ) {
    return false;
  }

  const rest = prose.slice(start + 1);
  const [next] = rest;

  const isTable =
    next?.line === opening.line + 1 && next.text.includes('|') && tableRulePattern.test(next.text);

  // A line of `=` or `-` that ends the paragraph makes a heading of it.
  const end = rest.find(
    (entry, index) =>
      entry.line !== opening.line + index + 1 ||
      !isParagraphLine(entry.text) ||
      underlinePattern.test(entry.text),
  );

  const isHeading =
    end !== undefined &&
    underlinePattern.test(end.text) &&
    end.line === opening.line + rest.indexOf(end) + 1;

  return !isTable && !isHeading;
}

// The sections of a feature file, in the order the file holds them.
export const featureFileSections = [
  'Sub-features',
  'How a user reaches it',
  'How to drive it',
  'Gotchas',
] as const;

const sectionList = featureFileSections.map((section) => `\`## ${section}\``).join(', ');

function collectSectionProblems(sections: readonly MarkdownLine[]): readonly FeatureFileProblem[] {
  const expected: readonly string[] = featureFileSections;

  const missing = expected
    .filter((section) => !sections.some((found) => found.text === section))
    .map((section) => ({
      line: 1,
      problem: `The file has no \`## ${section}\` section. A feature file has ${sectionList}, in that order, as \`guide create\` says.`,
    }));

  const extra = sections
    .filter(
      (found, index) =>
        !expected.includes(found.text) ||
        sections.findIndex((other) => other.text === found.text) !== index,
    )
    .map((found) => ({
      line: found.line,
      problem: `A feature file has no \`## ${found.text}\` section here. It has ${sectionList}, once each. Move the section's text into one of them, or into the feature file of its own feature.`,
    }));

  if (missing.length > 0 || extra.length > 0) {
    return [...missing, ...extra];
  }

  const misplaced = sections.find((found, index) => found.text !== expected[index]);

  return misplaced === undefined
    ? []
    : [
        {
          line: misplaced.line,
          problem: `\`## ${misplaced.text}\` is out of order. Put the sections in this order: ${sectionList}.`,
        },
      ];
}
