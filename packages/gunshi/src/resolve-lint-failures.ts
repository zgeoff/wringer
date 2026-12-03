import { buildFeatureFile, featuresFile, isGlobMatch, renderFeaturesFile } from '@wringer/core';
import type { Wringer } from '@wringer/core';
import { z } from 'zod';
import { buildJourneyScript } from './journey/build-journey-script.ts';
import type { JourneyScript } from './journey/build-journey-script.ts';
import { buildCallArgv } from './lint-command/build-call-argv.ts';
import { checkFeatureFile } from './lint-command/check-feature-file.ts';
import { collectDeadGlobs } from './lint-command/collect-dead-globs.ts';
import { collectJourneyCommands } from './lint-command/collect-journey-commands.ts';
import type { JourneyCommand, MarkdownFile } from './lint-command/collect-journey-commands.ts';
import { collectScriptFindings } from './lint-command/collect-script-findings.ts';
import { collectUnclaimedFiles } from './lint-command/collect-unclaimed-files.ts';
import { findJourneyPlaceholder } from './lint-command/find-journey-placeholder.ts';
import { parseSkillMetadata } from './lint-command/parse-skill-metadata.ts';
import type { SkillMetadata } from './lint-command/parse-skill-metadata.ts';
import {
  resolveJourneyProblem,
  resolveScriptCallProblem,
} from './lint-command/resolve-journey-problem.ts';
import { toComparableMarkdown } from './lint-command/to-comparable-markdown.ts';

export const lintFailureSchema = z.strictObject({
  // `where` names the feature, the glob group or the file that the check found at fault.
  check: z.enum([
    'paths',
    'unclaimed',
    'registry',
    'journey',
    'feature-file',
    'feature-table',
    'template',
  ]),
  where: z.string(),
  problem: z.string(),
});

type LintFailure = z.infer<typeof lintFailureSchema>;

export interface LintInput {
  // The registry with each feature's `paths` widened to every file it owns.
  readonly wringer: Wringer;

  // The registry as the repo wrote it, whose globs the dead-glob check reads. A file the walk
  // reaches that git ignores, such as a generated one, is no glob to fix. Defaults to `wringer`.
  readonly declared?: Wringer | undefined;

  // Every file of the repo that git tracks or does not ignore, relative to its root.
  readonly files: readonly string[];
  readonly skillPath: string;

  // The registry's own file, relative to the repo root, or null when it is unknown or lies outside
  // the repo.
  readonly registryFile: string | null;

  // The Markdown files of the verify skill's folder, its SKILL.md included when it exists.
  readonly skillFiles: readonly MarkdownFile[];
  readonly templateHash: string;
}

export interface LintResult {
  readonly commands: number;
  readonly failures: readonly LintFailure[];
}

// The lint failures of a repo: a `paths` glob that matches no file, a CLI line in the verify
// skill's code blocks that would fail to parse, and a skill that lacks the template version this
// package ships. It reads nothing; the CLI parser it calls is async but does no I/O.
export async function resolveLintFailures(input: LintInput): Promise<LintResult> {
  const skill = input.skillFiles.find((file) => file.path === input.skillPath);
  const metadata = skill === undefined ? null : parseSkillMetadata(skill.text);
  const cliWords = metadata?.ok === true ? metadata.cliWords : null;
  const featureFiles = collectPresentFeatureFiles(input);

  // A feature file's Journey runs as a bash script, which the syntax tree checks; every other code
  // block, such as a step of SKILL.md, still goes line by line.
  const scripts = featureFiles
    .filter((entry) => input.wringer.features.some((feature) => feature.name === entry.name))
    .map((entry) => ({ path: entry.file.path, script: buildJourneyScript(entry.file.text) }));

  const lineFiles = input.skillFiles.map((file) => {
    const script = scripts.find((entry) => entry.path === file.path)?.script;

    return script === undefined ? file : { ...file, text: maskJourney(file.text, script) };
  });

  const journeys = cliWords === null ? [] : collectJourneyCommands(lineFiles, cliWords);

  const journeyFailures = await Promise.all(
    journeys.map((journey) => resolveJourneyFailure(input.wringer, journey)),
  );

  const scriptChecks =
    cliWords === null
      ? []
      : await Promise.all(
          scripts.map((entry) =>
            resolveScriptFailures(input.wringer, entry.path, entry.script, cliWords),
          ),
        );

  const pathFailures = collectDeadGlobs(input.declared ?? input.wringer, input.files).map(
    (dead): LintFailure => ({
      check: 'paths',
      where: dead.where,
      problem: `The glob \`${dead.glob}\` matches no file. Write it relative to the repo root, as \`git ls-files\` prints paths, or remove it.`,
    }),
  );

  const unclaimedFailures = collectUnclaimedFiles(input.wringer, input.files).map(
    (file): LintFailure => ({
      check: 'unclaimed',
      where: file,
      problem:
        'No feature `paths`, shared or ignore glob matches the file. Add it to a feature, `.shared()` or `.ignore()`.',
    }),
  );

  return {
    commands: journeys.length + scriptChecks.reduce((sum, check) => sum + check.calls, 0),
    failures: [
      ...pathFailures,
      ...unclaimedFailures,
      ...collectRegistryFailures(input.wringer, input.registryFile),
      ...collectUploadFailures(input.wringer),
      ...journeyFailures.filter((failure) => failure !== null),
      ...scriptChecks.flatMap((check) => check.failures),
      ...collectFeatureFileFailures(input, cliWords),
      ...collectFeaturesFileFailures(input, skill !== undefined, cliWords),
      ...collectTemplateFailures(metadata, input.skillPath, input.templateHash),
    ],
  };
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

// The file with each line of its Journey's `bash` blocks left blank.
function maskJourney(text: string, script: JourneyScript): string {
  return text
    .split(/\r?\n/u)
    .map((line, index) => ((script.lines[index] ?? '') === '' ? line : ''))
    .join('\n');
}

async function resolveJourneyFailure(
  wringer: Wringer,
  journey: JourneyCommand,
): Promise<LintFailure | null> {
  const problem = await resolveJourneyLineProblem(wringer, journey);

  if (problem === null) {
    return null;
  }

  return {
    check: 'journey',
    where: `${journey.path}:${journey.line}`,
    problem: `\`${journey.text}\`: ${problem}`,
  };
}

function resolveJourneyLineProblem(
  wringer: Wringer,
  journey: JourneyCommand,
): Promise<string | null> {
  const placeholder = findJourneyPlaceholder(journey.text);

  if (placeholder !== null) {
    return Promise.resolve(
      `The shell reads \`${placeholder}\` as a redirect. Write the line as a command that runs as written, or move a command with a placeholder into inline code.`,
    );
  }

  if (journey.argv === null) {
    return Promise.resolve('The line has an unclosed quote.');
  }

  return resolveJourneyProblem(wringer, journey.argv);
}

interface ScriptCheck {
  readonly calls: number;
  readonly failures: readonly LintFailure[];
}

async function resolveScriptFailures(
  wringer: Wringer,
  path: string,
  script: JourneyScript,
  cliWords: readonly string[],
): Promise<ScriptCheck> {
  const found = collectScriptFindings(script.lines.join('\n'), cliWords);

  const callProblems = await Promise.all(
    found.calls.map(async (call) => {
      const problem = await resolveScriptCallProblem(wringer, buildCallArgv(wringer, call.words));

      return problem === null
        ? []
        : [{ line: call.line, problem: `\`${call.source}\`: ${problem}` }];
    }),
  );

  const failures = [...found.findings, ...callProblems.flat()]
    .toSorted((left, right) => left.line - right.line)
    .map((finding): LintFailure => ({
      check: 'journey',
      where: `${path}:${finding.line}`,
      problem: finding.problem,
    }));

  return { calls: found.calls.length, failures };
}

// The registry file must sit under a shared glob or a feature's `paths`, so a change to it makes
// the verdicts it can affect stale. An ignore glob does not count as cover.
function collectRegistryFailures(
  wringer: Wringer,
  registryFile: string | null,
): readonly LintFailure[] {
  if (registryFile === null) {
    return [];
  }

  const covered =
    isGlobMatch(registryFile, wringer.shared) ||
    wringer.features.some((feature) => isGlobMatch(registryFile, feature.paths));

  if (covered) {
    return [];
  }

  return [
    {
      check: 'registry',
      where: registryFile,
      problem:
        'No shared glob and no feature `paths` glob matches the registry file, so a change to it leaves every verdict standing. Add the file to `.shared()`.',
    },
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
