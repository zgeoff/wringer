import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { createWringer, local } from '@wringer/core';
import { readTemplateHash } from './lint-command/read-template-hash.ts';
import { resolveLintFailures } from './resolve-lint-failures.ts';
import { buildLintFixture } from './test-utils/build-lint-fixture.ts';
import { createDemoWringer } from './test-utils/create-demo-wringer.ts';

test.each([
  ['an integer', '3', 'a template version number, 3'],
  ['another hash', "'sha256:111111111111'", 'template sha256:111111111111'],
])(
  'it fails a skill whose `wringer-template` is %s, and the hint gives the new hash',
  (_case, recorded, problem) => {
    const skill = `---\nmetadata:\n  wringer-template: ${recorded}\n  wringer-command: bun verify\n---\n`;
    const wringer = createDemoWringer();

    const result = resolveLintFailures({
      wringer,
      ...buildLintFixture(wringer, skill),
      templateHash: 'sha256:0a1b2c3d4e5f',
    });

    expect(result).toStrictEqual([
      {
        check: 'template',
        where: 'skill/SKILL.md',
        problem: expect.stringMatching(
          new RegExp(`${problem}.*\`bun verify guide template\`.*\`sha256:0a1b2c3d4e5f\``, 'u'),
        ),
      },
    ]);
  },
);

test('it fails a missing verify skill', () => {
  const result = resolveLintFailures({
    wringer: createDemoWringer(),
    skillPath: 'skill/SKILL.md',
    skillFiles: [],
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result).toStrictEqual([
    {
      check: 'feature-file',
      where: 'feature greeting',
      problem: expect.stringContaining('`references/feature-greeting.md`'),
    },
    { check: 'template', where: 'skill/SKILL.md', problem: 'The verify skill is missing.' },
  ]);
});

test('it fails a target that uploads its evidence when the registry has no upload hook', () => {
  const wringer = createWringer({ name: 'demo' })
    .target('preview', { mode: 'attach', access: 'read-only', evidence: 'upload', host: local() })
    .build();

  const result = resolveLintFailures({
    wringer,
    ...buildLintFixture(
      wringer,
      '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n',
    ),
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result).toStrictEqual([
    {
      check: 'registry',
      where: 'target preview',
      problem:
        "The target sets `evidence: 'upload'` and the registry has no `upload` hook. Add `.hook('upload', createHostUploader(…))`, or set `evidence: 'local'`.",
    },
  ]);
});

test('it passes a target that uploads its evidence when the registry has the upload hook', () => {
  const wringer = createWringer({ name: 'demo' })
    .target('preview', { mode: 'attach', access: 'read-only', evidence: 'upload', host: local() })
    .hook('upload', {
      maxURLLength: 512,
      linkHosts: ['files.example'],
      upload: () => Promise.reject(new Error('unused')),
    })
    .build();

  const result = resolveLintFailures({
    wringer,
    ...buildLintFixture(
      wringer,
      '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n',
    ),
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result).toStrictEqual([]);
});

test('it fails a feature with no feature file', () => {
  const currentSkill =
    '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

  const wringer = createDemoWringer();
  const fixture = buildLintFixture(wringer, currentSkill);

  const result = resolveLintFailures({
    wringer,
    ...fixture,
    skillFiles: fixture.skillFiles.filter((file) => !file.path.endsWith('feature-greeting.md')),
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result).toStrictEqual([
    {
      check: 'feature-file',
      where: 'feature greeting',
      problem: expect.stringContaining('`references/feature-greeting.md`'),
    },
  ]);
});

test('it fails a feature file that matches no feature', () => {
  const currentSkill =
    '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

  const wringer = createDemoWringer();

  const result = resolveLintFailures({
    wringer,
    ...buildLintFixture(wringer, currentSkill, [
      {
        path: 'skill/references/feature-farewell.md',
        text: '# farewell\n',
      },
    ]),
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result).toStrictEqual([
    {
      check: 'feature-file',
      where: 'skill/references/feature-farewell.md:1',
      problem: expect.stringContaining('no feature named farewell'),
    },
  ]);
});

test.each([
  [
    'it has no Journey section',
    '# greeting\n\n## End state\n\n- Done.\n',
    'greeting.md:1',
    'no `## Journey`',
  ],
  [
    'it has no End state section',
    '# greeting\n\n## Journey\n\n```bash\nbun verify use --feature greeting\n```\n',
    'greeting.md:1',
    'no `## End state`',
  ],
  [
    'its Journey starts with another command',
    '# greeting\n\n## Journey\n\n```bash\nbun verify status\n```\n\n## End state\n\n- Done.\n',
    'greeting.md:6',
    'must be `bun verify use --feature greeting`',
  ],
  [
    'its Journey has no bash block',
    '# greeting\n\n## Journey\n\nRun it.\n\n## End state\n\n- Done.\n',
    'greeting.md:3',
    'no `bash` block',
  ],
])('it fails a feature file when %s', (_case, text, where, problem) => {
  const currentSkill =
    '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

  const wringer = createDemoWringer();
  const fixture = buildLintFixture(wringer, currentSkill);

  const result = resolveLintFailures({
    wringer,
    ...fixture,
    skillFiles: fixture.skillFiles.map((file) =>
      file.path.endsWith('feature-greeting.md') ? { path: file.path, text } : file,
    ),
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result).toStrictEqual([
    {
      check: 'feature-file',
      where: `skill/references/feature-${where}`,
      problem: expect.stringContaining(problem),
    },
  ]);
});

test('it fails a features file that an edit changed, and a missing one', () => {
  const currentSkill =
    '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

  const wringer = createDemoWringer();
  const fixture = buildLintFixture(wringer, currentSkill);

  const edited = resolveLintFailures({
    wringer,
    ...fixture,
    skillFiles: fixture.skillFiles.map((file) =>
      file.path === 'skill/references/features.md'
        ? { path: file.path, text: file.text.replace('Greet a visitor', 'Greet someone') }
        : file,
    ),
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  const missing = resolveLintFailures({
    wringer,
    ...fixture,
    skillFiles: fixture.skillFiles.filter((file) => file.path !== 'skill/references/features.md'),
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  const hint =
    'Write it with `bun verify features --markdown --get markdown > skill/references/features.md`.';

  expect([edited, missing]).toStrictEqual([
    [
      {
        check: 'feature-table',
        where: 'skill/references/features.md',
        problem: `The features file differs from the registry's features. ${hint}`,
      },
    ],
    [
      {
        check: 'feature-table',
        where: 'skill/references/features.md',
        problem: `The skill folder has no \`references/features.md\`. ${hint}`,
      },
    ],
  ]);
});

test('it passes a features file that a formatter padded', () => {
  const currentSkill =
    '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

  const wringer = createDemoWringer();
  const fixture = buildLintFixture(wringer, currentSkill);

  const result = resolveLintFailures({
    wringer,
    ...fixture,
    skillFiles: fixture.skillFiles.map((file) =>
      file.path === 'skill/references/features.md'
        ? {
            path: file.path,
            text: file.text.replaceAll(' | ', '   |   ').replaceAll('---', '-----'),
          }
        : file,
    ),
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result).toStrictEqual([]);
});

test('it passes an upgraded skill whose template example feature file is deleted', async () => {
  const templateSkill = await Bun.file(
    join(import.meta.dir, '..', 'guide', 'template', 'verify', 'SKILL.md'),
  ).text();

  const wringer = createDemoWringer();
  const fixture = buildLintFixture(wringer, templateSkill);

  const result = resolveLintFailures({
    wringer,
    ...fixture,
    templateHash: await readTemplateHash(),
  });

  expect(result).toStrictEqual([]);
});

test('it fails an upgraded skill that keeps the template example feature file', async () => {
  const templateFolder = join(import.meta.dir, '..', 'guide', 'template', 'verify');

  const [templateSkill, exampleFeature] = await Promise.all([
    Bun.file(join(templateFolder, 'SKILL.md')).text(),
    Bun.file(join(templateFolder, 'references', 'feature-add-item.md')).text(),
  ]);

  const wringer = createDemoWringer();

  const fixture = buildLintFixture(wringer, templateSkill, [
    { path: 'skill/references/feature-add-item.md', text: exampleFeature },
  ]);

  const result = resolveLintFailures({
    wringer,
    ...fixture,
    templateHash: await readTemplateHash(),
  });

  expect(result.filter((failure) => failure.check === 'feature-file')).toStrictEqual([
    {
      check: 'feature-file',
      where: 'skill/references/feature-add-item.md:1',
      problem:
        'The registry has no feature named add-item. Remove the file, or register the feature.',
    },
  ]);
});

test('it fails an upgraded skill that keeps the template example features file', async () => {
  const templateFolder = join(import.meta.dir, '..', 'guide', 'template', 'verify');

  const [templateSkill, exampleFeatures] = await Promise.all([
    Bun.file(join(templateFolder, 'SKILL.md')).text(),
    Bun.file(join(templateFolder, 'references', 'features.md')).text(),
  ]);

  const wringer = createDemoWringer();
  const fixture = buildLintFixture(wringer, templateSkill);

  const result = resolveLintFailures({
    wringer,
    ...fixture,
    skillFiles: fixture.skillFiles.map((file) =>
      file.path === 'skill/references/features.md'
        ? { path: file.path, text: exampleFeatures }
        : file,
    ),
    templateHash: await readTemplateHash(),
  });

  expect(result).toStrictEqual([
    {
      check: 'feature-table',
      where: 'skill/references/features.md',
      problem: expect.stringContaining("The features file differs from the registry's features."),
    },
  ]);
});

test('it quotes a skill folder with a space in the command that writes the features file', () => {
  const currentSkill =
    '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

  const wringer = createDemoWringer();
  const fixture = buildLintFixture(wringer, currentSkill, [], 'my skill');

  const result = resolveLintFailures({
    wringer,
    ...fixture,
    skillFiles: fixture.skillFiles.filter((file) => !file.path.endsWith('references/features.md')),
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result.map((failure) => failure.problem)).toStrictEqual([
    expect.stringContaining(
      "`bun verify features --markdown --get markdown > 'my skill/references/features.md'`",
    ),
  ]);
});
