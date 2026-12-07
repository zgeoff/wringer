import { buildFeatureFile, featuresFile, renderFeaturesFile } from '@wringer/core';
import type { Wringer } from '@wringer/core';
import { z } from 'zod';
import { checkFeatureFile } from './lint-command/check-feature-file.ts';
import { parseSkillMetadata } from './lint-command/parse-skill-metadata.ts';
import type { SkillMetadata } from './lint-command/parse-skill-metadata.ts';
import { toComparableMarkdown } from './lint-command/to-comparable-markdown.ts';

export const lintFailureSchema = z.strictObject({
  // `where` names the feature, the target or the file that the check found at fault.
  check: z.enum(['registry', 'feature-file', 'feature-table', 'template']),
  where: z.string(),
  problem: z.string(),
});

type LintFailure = z.infer<typeof lintFailureSchema>;

export interface MarkdownFile {
  readonly path: string;
  readonly text: string;
}

export interface LintInput {
  readonly wringer: Wringer;
  readonly skillPath: string;

  // The Markdown files of the verify skill's folder, its SKILL.md included when it exists.
  readonly skillFiles: readonly MarkdownFile[];
  readonly templateHash: string;
}

// The lint failures of a repo: an uploading target with no upload hook, a feature with no file or
// a misshapen one, a features file that differs from the registry, and a skill that lacks the
// template version this package ships. It reads nothing.
export function resolveLintFailures(input: LintInput): readonly LintFailure[] {
  const skill = input.skillFiles.find((file) => file.path === input.skillPath);
  const metadata = skill === undefined ? null : parseSkillMetadata(skill.text);
  const cliWords = metadata?.ok === true ? metadata.cliWords : null;

  return [
    ...collectUploadFailures(input.wringer),
    ...collectFeatureFileFailures(input, cliWords),
    ...collectFeaturesFileFailures(input, skill !== undefined, cliWords),
    ...collectTemplateFailures(metadata, input.skillPath, input.templateHash),
  ];
}

// A target that uploads its evidence needs the hook that does it, or `publish` fails.
function collectUploadFailures(wringer: Wringer): readonly LintFailure[] {
  if (wringer.hooks.upload !== undefined) {
    return [];
  }

  return [...wringer.targets]
    .filter(([, target]) => target.evidence === 'upload')
    .map(([name]): LintFailure => ({
      check: 'registry',
      where: `target ${name}`,
      problem:
        "The target sets `evidence: 'upload'` and the registry has no `upload` hook. Add `.hook('upload', createHostUploader(…))`, or set `evidence: 'local'`.",
    }));
}

// Each feature needs `references/feature-<name>.md` in the skill folder, each such file needs a
// feature, and each file needs the Journey and End state sections.
function collectFeatureFileFailures(
  input: LintInput,
  cliWords: readonly string[] | null,
): readonly LintFailure[] {
  const folder = input.skillPath.slice(0, input.skillPath.lastIndexOf('/') + 1);

  const names = new Set(input.wringer.features.map((feature) => feature.name));

  const missing = input.wringer.features.flatMap((feature): LintFailure[] => {
    const file = buildFeatureFile(feature.name);

    return input.skillFiles.some((candidate) => candidate.path === `${folder}${file}`)
      ? []
      : [
          {
            check: 'feature-file',
            where: `feature ${feature.name}`,
            problem: `The skill folder has no \`${file}\`. Write it with a Journey and an End state.`,
          },
        ];
  });

  const present = collectPresentFeatureFiles(input);

  const orphaned = present
    .filter((entry) => !names.has(entry.name))
    .map((entry): LintFailure => ({
      check: 'feature-file',
      where: `${entry.file.path}:1`,
      problem: `The registry has no feature named ${entry.name}. Remove the file, or register the feature.`,
    }));

  const misshapen = present
    .filter((entry) => names.has(entry.name))
    .flatMap((entry) =>
      checkFeatureFile(entry.file.text, entry.name, cliWords).map((found): LintFailure => ({
        check: 'feature-file',
        where: `${entry.file.path}:${found.line}`,
        problem: found.problem,
      })),
    );

  return [...missing, ...orphaned, ...misshapen];
}

const featureFilePattern = /^references\/feature-(?<name>.+)\.md$/u;

// Each `references/feature-<name>.md` in the skill folder, with the name it gives.
function collectPresentFeatureFiles(
  input: LintInput,
): readonly { readonly file: MarkdownFile; readonly name: string }[] {
  const folder = input.skillPath.slice(0, input.skillPath.lastIndexOf('/') + 1);

  return input.skillFiles.flatMap((file) => {
    const name = featureFilePattern.exec(file.path.slice(folder.length))?.groups?.['name'];

    return file.path.startsWith(folder) && name !== undefined ? [{ file, name }] : [];
  });
}

// The skill's `references/features.md` must match what `features --markdown` prints for the
// registry. A skill that is missing gets the template failure alone.
function collectFeaturesFileFailures(
  input: LintInput,
  hasSkill: boolean,
  cliWords: readonly string[] | null,
): readonly LintFailure[] {
  if (!hasSkill) {
    return [];
  }

  const folder = input.skillPath.slice(0, input.skillPath.lastIndexOf('/') + 1);
  const path = `${folder}${featuresFile}`;
  const file = input.skillFiles.find((candidate) => candidate.path === path);
  const command = `${[...(cliWords ?? [])].join(' ')} features --markdown --get markdown`.trim();
  const hint = `Write it with \`${command} > ${quoteShellWord(path)}\`.`;

  if (file === undefined) {
    return [
      {
        check: 'feature-table',
        where: path,
        problem: `The skill folder has no \`${featuresFile}\`. ${hint}`,
      },
    ];
  }

  if (
    toComparableMarkdown(file.text) ===
    toComparableMarkdown(renderFeaturesFile(input.wringer.features))
  ) {
    return [];
  }

  return [
    {
      check: 'feature-table',
      where: path,
      problem: `The features file differs from the registry's features. ${hint}`,
    },
  ];
}

// The path as one shell word: as it is when it holds only safe characters, or in single quotes.
function quoteShellWord(path: string): string {
  return /^[\w./@+-]+$/u.test(path) ? path : `'${path.replaceAll("'", String.raw`'\''`)}'`;
}

function collectTemplateFailures(
  metadata: SkillMetadata | null,
  skillPath: string,
  templateHash: string,
): readonly LintFailure[] {
  if (metadata === null) {
    return [{ check: 'template', where: skillPath, problem: 'The verify skill is missing.' }];
  }

  if (!metadata.ok) {
    return [{ check: 'template', where: skillPath, problem: metadata.reason }];
  }

  if (metadata.template === templateHash) {
    return [];
  }

  const recorded =
    typeof metadata.template === 'number'
      ? `a template version number, ${metadata.template}`
      : `template ${metadata.template}`;

  return [
    {
      check: 'template',
      where: skillPath,
      problem: `The skill records ${recorded}, and the installed @wringer/gunshi ships template ${templateHash}. Run \`bun verify guide template\` for the template folder, bring the skill up to date with it, and set \`metadata.wringer-template\` to \`${templateHash}\`.`,
    },
  ];
}
