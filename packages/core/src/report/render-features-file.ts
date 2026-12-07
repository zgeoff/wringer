import type { FeatureDefinition } from '../feature-definition.ts';

// The file of the verify skill that lists its features, relative to the skill folder. The repo
// writes it from `features --markdown`, and `lint` compares the two.
export const featuresFile = 'references/features.md';

// The text of the features file: a title, then a heading for each area, in the order of each
// area's first feature, with one line per feature that links to its file beside the features file.
// Two areas that differ only in their spacing make one heading, as Markdown reads them.
export function renderFeaturesFile(features: readonly FeatureDefinition[]): string {
  const areas = new Map<string, string[]>();

  for (const feature of features) {
    const file = buildFeatureFile(feature.name).slice('references/'.length);
    const heading = escapeName(feature.area);
    const lines = areas.get(heading) ?? [];

    lines.push(
      `- [${escapeName(feature.name)}](${escapeTarget(file)}): ${foldText(feature.summary)}`,
    );

    areas.set(heading, lines);
  }

  const sections = [...areas].map(([heading, lines]) => `\n## ${heading}\n\n${lines.join('\n')}`);

  return ['# Features', ...sections].join('\n');
}

// A name or an area as plain text: Markdown reads each of these characters as markup, such as the
// `]` that ends a link's text and the `#` that closes a heading, so each one is escaped.
function escapeName(text: string): string {
  return foldText(text).replaceAll(/[\\`*_[\]<>#&]/gu, String.raw`\$&`);
}

// A line break would end the list item or the heading, so each run of spacing folds to one space.
function foldText(text: string): string {
  return text.trim().replaceAll(/\s+/gu, ' ');
}

// A link target ends at a space or a parenthesis, a `#` starts its fragment and a `?` its query,
// and Markdown reads a backslash, `<`, `>`, `&` and a backtick as markup. Each one goes in as its
// percent code, and so do `%` and each character of spacing, so the target keeps every space.
function escapeTarget(text: string): string {
  return text.replaceAll(/[\\()<>#?&`%\s\p{Cc}]/gu, (character) =>
    [...new TextEncoder().encode(character)]
      .map((byte) => `%${byte.toString(16).toUpperCase().padStart(2, '0')}`)
      .join(''),
  );
}

// The feature's file, relative to the skill folder.
export function buildFeatureFile(name: string): string {
  return `references/feature-${name}.md`;
}
