import { buildFeatureFile, featuresFile, renderFeaturesFile } from '@wringer/core';
import type { Wringer } from '@wringer/core';
import type { MarkdownFile } from '../resolve-lint-failures.ts';

export interface LintFixture {
  readonly skillPath: string;
  readonly skillFiles: readonly MarkdownFile[];
}

// The inputs of `resolveLintFailures` for a skill in `skill/` that is valid but for the SKILL.md
// text the test gives: that SKILL.md, the wringer's features file, a valid file for each feature,
// and the extra files.
export function buildLintFixture(
  wringer: Wringer,
  skillText: string,
  extraFiles: readonly MarkdownFile[] = [],
  folder = 'skill',
): LintFixture {
  const skillFiles: readonly MarkdownFile[] = [
    { path: `${folder}/SKILL.md`, text: skillText },
    { path: `${folder}/${featuresFile}`, text: `${renderFeaturesFile(wringer.features)}\n` },
    ...wringer.features.map((feature) => ({
      path: `${folder}/${buildFeatureFile(feature.name)}`,
      text: [
        `# ${feature.name}`,
        '',
        '## Journey',
        '',
        '```bash',
        `bun verify use --feature ${feature.name}`,
        '```',
        '',
        '## End state',
        '',
        '- It works.',
        '',
      ].join('\n'),
    })),
    ...extraFiles,
  ];

  return {
    skillPath: `${folder}/SKILL.md`,
    skillFiles,
  };
}
