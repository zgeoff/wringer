import { buildFeatureFile, featuresFile, renderFeaturesFile } from '@wringer/core';
import type { Wringer } from '@wringer/core';
import { kebabnize } from 'gunshi/utils';
import { z } from 'zod';
import { buildCommandFlags } from '../gunshi-commands/build-command-flags.ts';
import type { CommandFlags } from '../gunshi-commands/build-command-flags.ts';
import { checkFeatureFile, featureFileSections } from './check-feature-file.ts';
import { collectBlockCommands } from './collect-block-commands.ts';
import { collectMapCommands } from './collect-map-commands.ts';
import { collectScriptWarnings } from './collect-script-warnings.ts';
import { findShellPlaceholder } from './find-shell-placeholder.ts';
import { htmlBlockStartPattern } from './html-block-start-pattern.ts';
import { parseSkillMetadata } from './parse-skill-metadata.ts';
import type { SkillMetadata } from './parse-skill-metadata.ts';
import { resolveCommandProblem } from './resolve-command-problem.ts';
import type { MarkdownFile } from './types.ts';

export const lintFailureSchema = z.strictObject({
  // `where` names the feature, the target or the file that the check found at fault.
  check: z.enum(['command', 'feature-file', 'feature-table', 'registry', 'template']),
  where: z.string(),
  problem: z.string(),
});

type LintFailure = z.infer<typeof lintFailureSchema>;

export const lintWarningSchema = z.strictObject({
  check: z.enum(['script']),
  where: z.string(),
  problem: z.string(),
});

export type LintWarning = z.infer<typeof lintWarningSchema>;

export interface LintInput {
  readonly wringer: Wringer;
  readonly skillPath: string;

  // The Markdown files of the verify skill's folder, its SKILL.md included when it exists.
  readonly skillFiles: readonly MarkdownFile[];
  readonly templateHash: string;
}

export interface LintFindings {
  readonly failures: readonly LintFailure[];
  readonly warnings: readonly LintWarning[];
}

// What `lint` finds in a repo: the failures, and the warnings of a feature file that reads like a
// test script. It reads nothing; the CLI parser it calls is async but does no I/O.
export async function resolveLintFindings(input: LintInput): Promise<LintFindings> {
  const skill = input.skillFiles.find((file) => file.path === input.skillPath);
  const metadata = skill === undefined ? null : parseSkillMetadata(skill.text);
  const cliWords = metadata?.ok === true ? metadata.cliWords : null;
  const featureFiles = collectPresentFeatureFiles(input);
  const waitFlags = collectWaitFlags(input.wringer);

  const commandFailures =
    cliWords === null ? [] : await resolveCommandFailures(input, featureFiles, cliWords);

  return {
    failures: [
      ...collectUploadFailures(input.wringer),
      ...commandFailures,
      ...collectFeatureFileFailures(input, featureFiles),
      ...collectFeaturesFileFailures(input, skill !== undefined, cliWords),
      ...collectTemplateFailures(metadata, input.skillPath, input.templateHash),
    ],
    warnings: featureFiles.flatMap((entry) =>
      collectScriptWarnings(entry.file.text, waitFlags).map((found): LintWarning => ({
        check: 'script',
        where: `${entry.file.path}:${found.line}`,
        problem: found.problem,
      })),
    ),
  };
}

interface FeatureFile {
  readonly file: MarkdownFile;
  readonly name: string;
}

const featureFilePattern = /^references\/feature-(?<name>.+)\.md$/u;

// Each `references/feature-<name>.md` in the skill folder, with the name it gives.
function collectPresentFeatureFiles(input: LintInput): readonly FeatureFile[] {
  const folder = input.skillPath.slice(0, input.skillPath.lastIndexOf('/') + 1);

  return input.skillFiles.flatMap((file) => {
    const name = featureFilePattern.exec(file.path.slice(folder.length))?.groups?.['name'];

    return file.path.startsWith(folder) && name !== undefined ? [{ file, name }] : [];
  });
}

// The flags of the registry's commands that work only with `--expect-data`, such as `--wait-ms`.
function collectWaitFlags(wringer: Wringer): readonly string[] {
  const names = [...wringer.commands.values()].flatMap(
    (command) => command.info.expectDataArgs ?? [],
  );

  return [...new Set(names.map((name) => `--${kebabnize(name)}`))];
}

// Each line of a `wringer` block, in any file of the skill, must be one whole command that the CLI
// takes. In a file that is no feature file, each line of another code block that calls the CLI
// gets the looser check: the words before the first shell operator must be a command the CLI takes.
async function resolveCommandFailures(
  input: LintInput,
  featureFiles: readonly FeatureFile[],
  cliWords: readonly string[],
): Promise<readonly LintFailure[]> {
  const flags = buildCommandFlags(input.wringer);

  const otherFiles = input.skillFiles.filter(
    (file) => !featureFiles.some((entry) => entry.file.path === file.path),
  );

  const mapLines = collectMapCommands(input.skillFiles, cliWords).map((command) => ({
    path: command.path,
    line: command.line,
    text: command.text,
    problem: command.ok
      ? resolveCommandProblem(input.wringer, flags, command.argv)
      : command.problem,
  }));

  const blockLines = collectBlockCommands(otherFiles, cliWords).map((command) => ({
    path: command.path,
    line: command.line,
    text: command.text,
    problem: resolveBlockLineProblem({ wringer: input.wringer, flags }, command.text, command.argv),
  }));

  const checked = await Promise.all(
    [...mapLines, ...blockLines].map(async (command): Promise<LintFailure | null> => {
      const problem = await command.problem;

      return problem === null
        ? null
        : {
            check: 'command',
            where: `${command.path}:${command.line}`,
            problem: `\`${command.text}\`: ${problem}`,
          };
    }),
  );

  return checked.filter((failure) => failure !== null);
}

interface CLIParser {
  readonly wringer: Wringer;
  readonly flags: CommandFlags;
}

function resolveBlockLineProblem(
  parser: CLIParser,
  text: string,
  argv: readonly string[] | null,
): Promise<string | null> {
  const placeholder = findShellPlaceholder(text);

  if (placeholder !== null) {
    return Promise.resolve(
      `The shell reads \`${placeholder}\` as a redirect. Write the line as a command that runs as written, or move a command with a placeholder into inline code.`,
    );
  }

  if (argv === null) {
    return Promise.resolve('The line has an unclosed quote.');
  }

  return resolveCommandProblem(parser.wringer, parser.flags, argv);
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

const sectionList = featureFileSections.map((section) => `\`## ${section}\``).join(', ');

// Each feature needs `references/feature-<name>.md` in the skill folder, each such file needs a
// feature, and each file needs the shape of a map.
function collectFeatureFileFailures(
  input: LintInput,
  present: readonly FeatureFile[],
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
            problem: `The skill folder has no \`${file}\`. Write it as a map: the title \`# ${feature.name}\`, an opening paragraph, then ${sectionList}.`,
          },
        ];
  });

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
      checkFeatureFile(entry.file.text, entry.name).map((found): LintFailure => ({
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

  const expected = collectIndexBlocks(renderFeaturesFile(input.wringer.features));

  if (collectIndexBlocks(file.text).join('\n') === expected.join('\n')) {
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

// How a line starts that Markdown never reads as more text of the list item above it: another
// item, a heading, a block quote, a code block or a rule. A block of HTML ends the item too.
const blockStartPattern =
  /^(?:[-*+](?: |$)|\d{1,9}[.)](?: |$)|#{1,6}(?: |$)|>|`{3}|~{3}|(?:[-*_] ?){3,}$)/u;

// The index as its title, headings and list items, in order, each with its indent. A formatter
// wraps a long item, so a line after an item that starts no other block goes on that item.
// Headings and items run together on one line make one block, as Markdown reads them.
function collectIndexBlocks(text: string): readonly string[] {
  const blocks: string[] = [];
  let isItemOpen = false;

  for (const line of text.split(/\r?\n/u)) {
    const indent = /^\s*/u.exec(line)?.[0] ?? '';
    const trimmed = line.trim().replaceAll(/\s+/gu, ' ');
    const startsBlock = blockStartPattern.test(trimmed) || htmlBlockStartPattern.test(trimmed);
    const isContinuation: boolean = trimmed !== '' && isItemOpen && !startsBlock;

    if (isContinuation) {
      blocks.push(`${blocks.pop() ?? ''} ${trimmed}`);
    } else if (trimmed !== '') {
      blocks.push(`${indent}${trimmed}`);
    }

    isItemOpen = isContinuation || trimmed.startsWith('- ');
  }

  return blocks;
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
