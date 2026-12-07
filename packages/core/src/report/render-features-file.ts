import type { FeatureDefinition } from '../feature-definition.ts';

// The file of the verify skill that lists its features, relative to the skill folder. The repo
// writes it from `features --markdown`, and `lint` compares the two.
export const featuresFile = 'references/features.md';

// The text of the features file: a title, a line on when to read it, a line on how to write it, and
// a table with a row per feature. Each row links to the feature's file, relative to the features file's own folder.
export function renderFeaturesFile(features: readonly FeatureDefinition[]): string {
  const rows = features.map((feature) => {
    const file = buildFeatureFile(feature.name).slice('references/'.length);

    return `| ${escapeCell(feature.name)} | ${escapeCell(feature.summary)} | [${escapeCell(file)}](${escapeTarget(file)}) |`;
  });

  return [
    '# Features',
    '',
    "Read a feature's file before you drive the feature.",
    '',
    'Write this file with `features --markdown --get markdown`. `lint` fails a hand edit.',
    '',
    '| Feature | Summary | File |',
    '| --- | --- | --- |',
    ...rows,
  ].join('\n');
}

// The feature's file, relative to the skill folder.
export function buildFeatureFile(name: string): string {
  return `references/feature-${name}.md`;
}

// A backslash goes first, so the backslash that escapes a pipe is never itself escaped.
function escapeCell(text: string): string {
  return text
    .replaceAll('\\', String.raw`\\`)
    .replaceAll('|', String.raw`\|`)
    .replaceAll(/\s*\n\s*/gu, ' ');
}

// A link target ends at a space or an unescaped parenthesis, and a `#` starts its fragment, so each
// of those is escaped too.
function escapeTarget(text: string): string {
  return escapeCell(text)
    .replaceAll(/[()<>]/gu, String.raw`\$&`)
    .replaceAll(' ', '%20')
    .replaceAll('#', '%23');
}
