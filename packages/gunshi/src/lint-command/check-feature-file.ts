import { parseMarkdownBlocks } from './parse-markdown-blocks.ts';
import type { MarkdownLine } from './parse-markdown-blocks.ts';

export interface FeatureFileProblem {
  readonly line: number;
  readonly problem: string;
}

const shellLanguages = new Set(['bash', 'sh', 'shell', 'zsh']);

// Why a feature file is not a map: its one `#` title differs from the feature's name, it has no
// text between the title and the first section, its `##` sections are not the four of a map in
// their order, it holds a shell code block, or a `wringer` block stands inside a list or a quote.
export function checkFeatureFile(text: string, name: string): readonly FeatureFileProblem[] {
  const parsed = parseMarkdownBlocks(text);
  const titles = collectHeadings(parsed.prose, 1);
  const sections = collectHeadings(parsed.prose, 2);
  const [title, ...moreTitles] = titles;
  const firstSectionLine = sections[0]?.line ?? Number.POSITIVE_INFINITY;

  const hasOpening =
    title !== undefined &&
    parsed.prose.some(
      (entry) =>
        entry.line > title.line && entry.line < firstSectionLine && entry.text.trim() !== '',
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
    ...parsed.blocks
      .filter((block) => block.language === 'wringer' && block.isNested)
      .map((block) => ({
        line: block.line,
        problem:
          'The `wringer` block stands inside a list or a block quote, or after spaces. Start its fence at the first column of the line, outside any list or quote.',
      })),
  ];
}

function collectHeadings(prose: readonly MarkdownLine[], level: number): readonly MarkdownLine[] {
  // Markdown reads a heading with up to three spaces before it, and drops a closing run of `#`.
  const pattern = new RegExp(
    String.raw`^ {0,3}#{${level}}(?:\s+(?<title>.*?))?(?:\s+#+)?\s*$`,
    'u',
  );

  return prose.flatMap((entry) => {
    const found = pattern.exec(entry.text);

    return found === null ? [] : [{ line: entry.line, text: found.groups?.['title'] ?? '' }];
  });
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
