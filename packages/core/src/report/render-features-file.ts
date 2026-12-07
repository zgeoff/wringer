import type { FeatureDefinition } from '../feature-definition.ts';

// The file of the verify skill that lists its features, relative to the skill folder. The repo
// writes it from `features --markdown`, and `lint` compares the two.
export const featuresFile = 'references/features.md';

// The text of the features file: a title, then a heading for each area with one line per feature,
// which links to the feature's file relative to the features file's own folder. An area stands
// where its first feature stands in the list, and holds each of its features in the order given.
export function renderFeaturesFile(features: readonly FeatureDefinition[]): string {
  const areas = new Map<string, string[]>();

  for (const feature of features) {
    const file = buildFeatureFile(feature.name).slice('references/'.length);
    const lines = areas.get(feature.area) ?? [];

    lines.push(
      `- [${escapeText(feature.name)}](${escapeTarget(file)}): ${escapeText(feature.summary)}`,
    );

    areas.set(feature.area, lines);
  }

  const sections = [...areas].map(
    ([area, lines]) => `\n## ${escapeText(area)}\n\n${lines.join('\n')}`,
  );

  return ['# Features', ...sections].join('\n');
}

// The feature's file, relative to the skill folder.
export function buildFeatureFile(name: string): string {
  return `references/feature-${name}.md`;
}

// A line break would end the list item, so it folds to a space.
function escapeText(text: string): string {
  return text.replaceAll(/\s*\n\s*/gu, ' ');
}

// A link target ends at a space or an unescaped parenthesis, and a `#` starts its fragment, so each
// of those is escaped too.
function escapeTarget(text: string): string {
  return escapeText(text)
    .replaceAll(/[\\()<>]/gu, String.raw`\$&`)
    .replaceAll(' ', '%20')
    .replaceAll('#', '%23');
}
