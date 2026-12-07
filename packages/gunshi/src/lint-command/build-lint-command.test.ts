import { expect, onTestFinished, test } from 'bun:test';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import {
  createNodePullRequestHost,
  createNodeRepoHost,
  createRepoState,
  envelopeSchema,
} from '@wringer/core';
import { createTestRepo } from '@wringer/core/test-utils/create-test-repo.ts';
import { buildCLIWringer } from '../build-cli-wringer.ts';
import { readRepoRoot } from '../read-repo-root.ts';
import { runCLI } from '../run-cli.ts';
import { createDemoWringer } from '../test-utils/create-demo-wringer.ts';
import { writeLintSkill } from '../test-utils/write-lint-skill.ts';
import { readTemplateHash } from './read-template-hash.ts';

// `lint` runs through the CLI in a real git repo, with no run, as CI calls it.
async function setupTest() {
  const wringer = createDemoWringer();

  const repo = await createTestRepo();

  onTestFinished(() => {
    repo.remove();
  });

  const stdout: string[] = [];

  const ports = {
    cwd: repo.root,
    isTTY: false,
    isAgent: false,
    env: {},
    writeStdout: (text: string) => {
      stdout.push(text);
    },
    writeStderr: () => {},
    readRepoRoot,
    openRepo: (root: string) => ({
      state: createRepoState(root, wringer.stateDir),
      repoHost: createNodeRepoHost(),
      pullRequests: createNodePullRequestHost(root),
      supervisor: {
        start: () => Promise.reject(new Error('lint starts no supervisor')),
        call: () => Promise.reject(new Error('lint calls no supervisor')),
      },
    }),
    runSupervisor: () => Promise.reject(new Error('lint runs no supervisor')),
  };

  return {
    root: repo.root,
    git: repo.git,
    stdout,
    readEnvelope: () => {
      const printed: unknown = JSON.parse(stdout.join(''));

      return envelopeSchema.parse(printed);
    },
    writeSkill: (skillText: string) => writeLintSkill(repo.root, wringer, skillText),
    lint: (skillFolder: string, ...flags: readonly string[]) =>
      runCLI(buildCLIWringer(wringer, skillFolder), {
        ...ports,
        argv: ['lint', ...flags],
      }),
  };
}

test.each([
  ['as the repo wrote it', 'docs/verify'],
  ['with a leading dot segment and a trailing slash', './docs/verify/'],
])(
  'it passes a repo whose feature files match the registry and whose skill is current, with the skill folder %s',
  async (_case, skillFolder) => {
    const ctx = await setupTest();

    await ctx.writeSkill(
      `---\nmetadata:\n  wringer-template: ${await readTemplateHash()}\n  wringer-command: bun verify\n---\n`,
    );

    const exitCode = await ctx.lint(skillFolder, '--json');

    expect({
      exitCode,
      envelope: ctx.readEnvelope(),
    }).toStrictEqual({
      exitCode: 0,
      envelope: expect.objectContaining({
        ok: true,
        data: { skill: 'docs/verify/SKILL.md', failures: [], warnings: [] },
      }),
    });
  },
);

test('it passes with exit code 0 and lists a `script` warning for a feature file with a numbered list', async () => {
  const ctx = await setupTest();

  await ctx.writeSkill(
    `---\nmetadata:\n  wringer-template: ${await readTemplateHash()}\n  wringer-command: bun verify\n---\n`,
  );

  const featurePath = join(ctx.root, 'docs/verify/references/feature-greeting.md');

  const feature = await Bun.file(featurePath).text();

  await Bun.write(featurePath, feature.replace('- Open the app.', '1. Open the app.'));

  const exitCode = await ctx.lint('docs/verify', '--json');

  expect({
    exitCode,
    envelope: ctx.readEnvelope(),
  }).toStrictEqual({
    exitCode: 0,
    envelope: expect.objectContaining({
      ok: true,
      data: {
        skill: 'docs/verify/SKILL.md',
        failures: [],
        warnings: [
          {
            check: 'script',
            where: 'docs/verify/references/feature-greeting.md:11',
            problem:
              'The file has a numbered list. Keep it when it says in order how a user reaches something. Move steps with a result to check after each one to a test.',
          },
        ],
      },
    }),
  });
});

test('it passes a wringer line that calls `guide` or `lint`, which the CLI adds to the registry', async () => {
  const ctx = await setupTest();

  await ctx.writeSkill(
    `---\nmetadata:\n  wringer-template: ${await readTemplateHash()}\n  wringer-command: bun verify\n---\n`,
  );

  const featurePath = join(ctx.root, 'docs/verify/references/feature-greeting.md');

  const feature = await Bun.file(featurePath).text();

  await Bun.write(
    featurePath,
    feature.replace(
      'bun verify use --feature greeting',
      'bun verify guide create\nbun verify lint',
    ),
  );

  const exitCode = await ctx.lint('docs/verify', '--json');

  expect({ exitCode, data: ctx.readEnvelope().data }).toStrictEqual({
    exitCode: 0,
    data: { skill: 'docs/verify/SKILL.md', failures: [], warnings: [] },
  });
});

test('it fails with exit code 1 on a skill that records another template', async () => {
  const ctx = await setupTest();

  await ctx.writeSkill(
    '---\nmetadata:\n  wringer-template: sha256:111111111111\n  wringer-command: bun verify\n---\n',
  );

  const exitCode = await ctx.lint('docs/verify', '--json');

  expect({
    exitCode,
    envelope: ctx.readEnvelope(),
  }).toStrictEqual({
    exitCode: 1,
    envelope: expect.objectContaining({
      ok: false,
      data: {
        skill: 'docs/verify/SKILL.md',
        failures: [
          {
            check: 'template',
            where: 'docs/verify/SKILL.md',
            problem: expect.stringContaining('template sha256:111111111111'),
          },
        ],
        warnings: [],
      },
    }),
  });
});

test('it treats a tracked feature file that the working tree deleted as gone', async () => {
  const ctx = await setupTest();

  await ctx.writeSkill(
    `---\nmetadata:\n  wringer-template: ${await readTemplateHash()}\n  wringer-command: bun verify\n---\n`,
  );

  await ctx.git('add', '.');
  await ctx.git('commit', '--quiet', '-m', 'add the skill');

  await rm(join(ctx.root, 'docs/verify/references/feature-greeting.md'));

  await ctx.lint('docs/verify', '--json');

  expect(ctx.readEnvelope().data).toStrictEqual({
    skill: 'docs/verify/SKILL.md',
    failures: [
      {
        check: 'feature-file',
        where: 'feature greeting',
        problem:
          'The skill folder has no `references/feature-greeting.md`. Write it as a map: the title `# greeting`, an opening paragraph, then `## Sub-features`, `## How a user reaches it`, `## How to drive it`, `## Gotchas`.',
      },
    ],
    warnings: [],
  });
});

test('it prints each failure with its place for a person', async () => {
  const ctx = await setupTest();
  const exitCode = await ctx.lint('docs/verify', '--human');

  expect({ exitCode, stdout: ctx.stdout.join('') }).toStrictEqual({
    exitCode: 1,
    stdout:
      'lint failed (check-failed): 2 lint failure(s). feature greeting: The skill folder has no `references/feature-greeting.md`. Write it as a map: the title `# greeting`, an opening paragraph, then `## Sub-features`, `## How a user reaches it`, `## How to drive it`, `## Gotchas`. docs/verify/SKILL.md: The verify skill is missing.\nhint: Fix each failure in the registry or the verify skill, then run `lint` again.\n',
  });
});

test.each([
  ['passes', '', 0],
  ['fails', '\n## Notes\n', 1],
])(
  'it prints each warning with --brief when lint %s with more data than an envelope holds',
  async (_outcome, extraSection, expectedExitCode) => {
    const ctx = await setupTest();

    await ctx.writeSkill(
      `---\nmetadata:\n  wringer-template: ${await readTemplateHash()}\n  wringer-command: bun verify\n---\n`,
    );

    const featurePath = join(ctx.root, 'docs/verify/references/feature-greeting.md');

    const feature = await Bun.file(featurePath).text();

    const asserted = `bun verify use --feature greeting --expect-data '{}'\n`.repeat(300);

    await Bun.write(
      featurePath,
      `${feature.replace('bun verify use --feature greeting\n', asserted)}${extraSection}`,
    );

    const exitCode = await ctx.lint('docs/verify', '--brief');

    // Each of the 300 lines warns, and so does the block that holds them.
    expect({
      exitCode,
      warnings: ctx.stdout
        .join('')
        .match(/warning\.script=docs\/verify\/references\/feature-greeting\.md:\d+: /gu)?.length,
    }).toStrictEqual({ exitCode: expectedExitCode, warnings: 301 });
  },
);

test.each([
  ['passes', '', 0],
  ['fails', '\n## Notes\n', 1],
])(
  'it prints each warning with --human when lint %s with more data than an envelope holds',
  async (_outcome, extraSection, expectedExitCode) => {
    const ctx = await setupTest();

    await ctx.writeSkill(
      `---\nmetadata:\n  wringer-template: ${await readTemplateHash()}\n  wringer-command: bun verify\n---\n`,
    );

    const featurePath = join(ctx.root, 'docs/verify/references/feature-greeting.md');

    const feature = await Bun.file(featurePath).text();

    const asserted = `bun verify use --feature greeting --expect-data '{}'\n`.repeat(300);

    await Bun.write(
      featurePath,
      `${feature.replace('bun verify use --feature greeting\n', asserted)}${extraSection}`,
    );

    const exitCode = await ctx.lint('docs/verify', '--human');

    // Each of the 300 lines warns, and so does the block that holds them.
    expect({
      exitCode,
      warnings: ctx.stdout
        .join('')
        .match(/^warning \(script\): docs\/verify\/references\/feature-greeting\.md:\d+: /gmu)
        ?.length,
    }).toStrictEqual({ exitCode: expectedExitCode, warnings: 301 });
  },
);
