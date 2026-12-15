import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { createWringer, local } from '@wringer/core';
import { buildLintFixture } from '../test-utils/build-lint-fixture.ts';
import { createDemoWringer } from '../test-utils/create-demo-wringer.ts';
import { readTemplateHash } from './read-template-hash.ts';
import { resolveLintFindings } from './resolve-lint-findings.ts';

test.each([
  ['an integer', '3', 'a template version number, 3'],
  ['another hash', "'sha256:111111111111'", 'template sha256:111111111111'],
])(
  'it fails a skill whose `wringer-template` is %s, and the hint gives the new hash',
  async (_case, recorded, problem) => {
    const skill = `---\nmetadata:\n  wringer-template: ${recorded}\n  wringer-command: bun verify\n---\n`;
    const wringer = createDemoWringer();

    const result = await resolveLintFindings({
      wringer,
      ...buildLintFixture(wringer, skill),
      templateHash: 'sha256:0a1b2c3d4e5f',
    });

    expect(result.failures).toStrictEqual([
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

test('it fails a missing verify skill', async () => {
  const result = await resolveLintFindings({
    wringer: createDemoWringer(),
    skillPath: 'skill/SKILL.md',
    skillFiles: [],
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result.failures).toStrictEqual([
    {
      check: 'feature-file',
      where: 'feature greeting',
      problem: expect.stringContaining('`references/feature-greeting.md`'),
    },
    { check: 'template', where: 'skill/SKILL.md', problem: 'The verify skill is missing.' },
  ]);
});

test('it fails a target that uploads its evidence when the registry has no upload hook', async () => {
  const wringer = createWringer({ name: 'demo' })
    .target('preview', { mode: 'attach', access: 'read-only', evidence: 'upload', host: local() })
    .build();

  const result = await resolveLintFindings({
    wringer,
    ...buildLintFixture(
      wringer,
      '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n',
    ),
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result.failures).toStrictEqual([
    {
      check: 'registry',
      where: 'target preview',
      problem:
        "The target sets `evidence: 'upload'` and the registry has no `upload` hook. Add `.hook('upload', createHostUploader(…))`, or set `evidence: 'local'`.",
    },
  ]);
});

test('it passes a target that uploads its evidence when the registry has the upload hook', async () => {
  const wringer = createWringer({ name: 'demo' })
    .target('preview', { mode: 'attach', access: 'read-only', evidence: 'upload', host: local() })
    .hook('upload', {
      maxURLLength: 512,
      linkHosts: ['files.example'],
      upload: () => Promise.reject(new Error('unused')),
    })
    .build();

  const result = await resolveLintFindings({
    wringer,
    ...buildLintFixture(
      wringer,
      '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n',
    ),
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result).toStrictEqual({ failures: [], warnings: [] });
});

test('it fails a feature with no feature file', async () => {
  const currentSkill =
    '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

  const wringer = createDemoWringer();
  const fixture = buildLintFixture(wringer, currentSkill);

  const result = await resolveLintFindings({
    wringer,
    ...fixture,
    skillFiles: fixture.skillFiles.filter((file) => !file.path.endsWith('feature-greeting.md')),
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result.failures).toStrictEqual([
    {
      check: 'feature-file',
      where: 'feature greeting',
      problem: expect.stringContaining('`references/feature-greeting.md`'),
    },
  ]);
});

test('it fails a feature file that matches no feature', async () => {
  const currentSkill =
    '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

  const wringer = createDemoWringer();

  const result = await resolveLintFindings({
    wringer,
    ...buildLintFixture(wringer, currentSkill, [
      {
        path: 'skill/references/feature-farewell.md',
        text: '# farewell\n',
      },
    ]),
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result.failures).toStrictEqual([
    {
      check: 'feature-file',
      where: 'skill/references/feature-farewell.md:1',
      problem: expect.stringContaining('no feature named farewell'),
    },
  ]);
});

test.each([
  [
    'it lacks a section',
    (text: string) => text.replace('## Gotchas\n\n- None yet.\n', ''),
    'greeting.md:1',
    'The file has no `## Gotchas` section.',
  ],
  [
    'it has a section that a map has no place for',
    (text: string) => `${text}\n## End state\n\n- Done.\n`,
    'greeting.md:23',
    'A feature file has no `## End state` section here.',
  ],
  [
    'it holds a bash block',
    (text: string) => text.replace('```wringer', '```bash'),
    'greeting.md:15',
    'A feature file holds no `bash` block. Move each command to a `wringer` block, one whole command to a line, and move an exact check to a test.',
  ],
])('it fails a feature file when %s', async (_case, edit, where, problem) => {
  const currentSkill =
    '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

  const wringer = createDemoWringer();
  const fixture = buildLintFixture(wringer, currentSkill);

  const result = await resolveLintFindings({
    wringer,
    ...fixture,
    skillFiles: fixture.skillFiles.map((file) =>
      file.path.endsWith('feature-greeting.md') ? { path: file.path, text: edit(file.text) } : file,
    ),
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result).toStrictEqual({
    failures: [
      {
        check: 'feature-file',
        where: `skill/references/feature-${where}`,
        problem: expect.stringContaining(problem),
      },
    ],
    warnings: [],
  });
});

test.each([
  ['a pipe', 'bun verify status | cat', 'The line holds a pipe.'],
  ['a variable', 'bun verify action greet --name "$NAME"', 'The line holds a variable.'],
  [
    'a substitution',
    'bun verify action greet --name $(whoami)',
    'The line holds a command substitution.',
  ],
  [
    'a glob character outside quotes',
    'bun verify action greet --name Wre?',
    'The line holds `?` outside quotes, which the shell matches against file names.',
  ],
  ['a command the registry lacks', 'bun verify action wave --name Wren', 'wave'],
  ['a flag the command lacks', 'bun verify action greet --name Wren --shout', 'shout'],
  ['an argument its schema refuses', 'bun verify action greet', 'name'],
  [
    'two flags the command lacks',
    'bun verify action greet --name Wren --shout --wave',
    '--shout: The command takes no such flag. --wave: The command takes no such flag.',
  ],
  [
    'two arguments its schema refuses',
    'bun verify ship --mode post --counter east',
    '--address: Invalid input: expected object, received undefined Unrecognized key: "counter"',
  ],
  [
    'a feature the registry lacks',
    'bun verify use --feature farewell',
    'The feature map has no feature named farewell.',
  ],
])(
  'it fails a wringer line of a feature file with %s, as check `command`',
  async (_case, line, problem) => {
    const currentSkill =
      '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

    const wringer = createDemoWringer();
    const fixture = buildLintFixture(wringer, currentSkill);

    const result = await resolveLintFindings({
      wringer,
      ...fixture,
      skillFiles: fixture.skillFiles.map((file) =>
        file.path.endsWith('feature-greeting.md')
          ? { path: file.path, text: file.text.replace('bun verify use --feature greeting', line) }
          : file,
      ),
      templateHash: 'sha256:0a1b2c3d4e5f',
    });

    const pattern = new RegExp(`^\`${RegExp.escape(line)}\`: .*${RegExp.escape(problem)}`, 'u');

    expect(result).toStrictEqual({
      failures: [
        {
          check: 'command',
          where: 'skill/references/feature-greeting.md:16',
          problem: expect.stringMatching(pattern),
        },
      ],
      warnings: [],
    });
  },
);

test('it passes a wringer line that is one whole command, under a comment and a blank line', async () => {
  const currentSkill =
    '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

  const wringer = createDemoWringer();
  const fixture = buildLintFixture(wringer, currentSkill);

  const result = await resolveLintFindings({
    wringer,
    ...fixture,
    skillFiles: fixture.skillFiles.map((file) =>
      file.path.endsWith('feature-greeting.md')
        ? {
            path: file.path,
            text: file.text.replace(
              'bun verify use --feature greeting',
              "# Greet twice.\n\nbun verify action greet --name 'Wren Hale' --times 2",
            ),
          }
        : file,
    ),
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result).toStrictEqual({ failures: [], warnings: [] });
});

test('it passes a wringer line with a dollar sign that ends a double-quoted value', async () => {
  const currentSkill =
    '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

  const wringer = createDemoWringer();
  const fixture = buildLintFixture(wringer, currentSkill);

  const result = await resolveLintFindings({
    wringer,
    ...fixture,
    skillFiles: fixture.skillFiles.map((file) =>
      file.path.endsWith('feature-greeting.md')
        ? {
            path: file.path,
            text: file.text.replace(
              'bun verify use --feature greeting',
              'bun verify action greet --name "Wren$"',
            ),
          }
        : file,
    ),
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result).toStrictEqual({ failures: [], warnings: [] });
});

test('it fails a wringer block and a bash block inside a block quote of a feature file', async () => {
  const currentSkill =
    '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

  const wringer = createDemoWringer();
  const fixture = buildLintFixture(wringer, currentSkill);

  const quoted = [
    '',
    '> ```wringer',
    '> bun verify action wave',
    '> ```',
    '>',
    '> ```bash',
    '> ls',
    '> ```',
    '',
  ].join('\n');

  const result = await resolveLintFindings({
    wringer,
    ...fixture,
    skillFiles: fixture.skillFiles.map((file) =>
      file.path.endsWith('feature-greeting.md')
        ? { path: file.path, text: `${file.text}${quoted}` }
        : file,
    ),
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result).toStrictEqual({
    failures: [
      {
        check: 'command',
        where: 'skill/references/feature-greeting.md:24',
        problem: expect.stringContaining('`> bun verify action wave`: The line holds a redirect.'),
      },
      {
        check: 'feature-file',
        where: 'skill/references/feature-greeting.md:27',
        problem: expect.stringContaining('A feature file holds no `bash` block.'),
      },
      {
        check: 'feature-file',
        where: 'skill/references/feature-greeting.md:23',
        problem: expect.stringContaining('Start its fence at the first column of the line'),
      },
    ],
    warnings: [],
  });
});

test('it checks a bash line of SKILL.md up to its first shell operator, as check `command`', async () => {
  const skill = [
    '---',
    'metadata:',
    '  wringer-template: sha256:0a1b2c3d4e5f',
    '  wringer-command: bun verify',
    '---',
    '',
    '```bash',
    'bun verify status | cat',
    'bun verify action wave | cat',
    'bun verify use --feature <feature>',
    'bun verify status | echo <file>',
    '```',
  ].join('\n');

  const wringer = createDemoWringer();

  const result = await resolveLintFindings({
    wringer,
    ...buildLintFixture(wringer, skill),
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result).toStrictEqual({
    failures: [
      {
        check: 'command',
        where: 'skill/SKILL.md:9',
        problem: expect.stringMatching(/^`bun verify action wave \| cat`: .*wave/u),
      },
      {
        check: 'command',
        where: 'skill/SKILL.md:10',
        problem: expect.stringContaining('The shell reads `<feature>` as a redirect.'),
      },
    ],
    warnings: [],
  });
});

test('it gives no warning for --expect-data on a line that passes a flag the command waits with', async () => {
  const currentSkill =
    '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

  const wringer = createDemoWringer();
  const fixture = buildLintFixture(wringer, currentSkill);

  const result = await resolveLintFindings({
    wringer,
    ...fixture,
    skillFiles: fixture.skillFiles.map((file) =>
      file.path.endsWith('feature-greeting.md')
        ? {
            path: file.path,
            text: file.text.replace(
              'bun verify use --feature greeting',
              `bun verify count --wait-ms 2000 --expect-data '{"stock":3}'`,
            ),
          }
        : file,
    ),
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result).toStrictEqual({ failures: [], warnings: [] });
});

test.each([
  [
    'a wringer block of more than 8 lines',
    (text: string) =>
      text.replace(
        'bun verify use --feature greeting',
        Array.from({ length: 9 }, () => 'bun verify status').join('\n'),
      ),
    'greeting.md:15',
    'The `wringer` block holds 9 lines, more than 8.',
  ],
  [
    'a wringer line with --expect-data',
    (text: string) =>
      text.replace(
        'bun verify use --feature greeting',
        `bun verify status --expect-data '{"target":"local"}'`,
      ),
    'greeting.md:16',
    'The line checks a value with `--expect-data`.',
  ],
  [
    'a numbered list',
    (text: string) => text.replace('- Open the app.', '1. Open the app.\n2. Press Greet.'),
    'greeting.md:11',
    'The file has a numbered list.',
  ],
])(
  'it warns with `script` of a feature file with %s, and fails nothing',
  async (_case, edit, where, problem) => {
    const currentSkill =
      '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

    const wringer = createDemoWringer();
    const fixture = buildLintFixture(wringer, currentSkill);

    const result = await resolveLintFindings({
      wringer,
      ...fixture,
      skillFiles: fixture.skillFiles.map((file) =>
        file.path.endsWith('feature-greeting.md')
          ? { path: file.path, text: edit(file.text) }
          : file,
      ),
      templateHash: 'sha256:0a1b2c3d4e5f',
    });

    expect(result).toStrictEqual({
      failures: [],
      warnings: [
        {
          check: 'script',
          where: `skill/references/feature-${where}`,
          problem: expect.stringContaining(problem),
        },
      ],
    });
  },
);

test('it fails a features file that an edit changed, and a missing one', async () => {
  const currentSkill =
    '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

  const wringer = createDemoWringer();
  const fixture = buildLintFixture(wringer, currentSkill);

  const edited = await resolveLintFindings({
    wringer,
    ...fixture,
    skillFiles: fixture.skillFiles.map((file) =>
      file.path === 'skill/references/features.md'
        ? { path: file.path, text: file.text.replace('Greet a visitor', 'Greet someone') }
        : file,
    ),
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  const missing = await resolveLintFindings({
    wringer,
    ...fixture,
    skillFiles: fixture.skillFiles.filter((file) => file.path !== 'skill/references/features.md'),
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  const hint =
    'Write it with `bun verify features --markdown --get markdown > skill/references/features.md`.';

  expect([edited.failures, missing.failures]).toStrictEqual([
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

test.each([
  ['headings and items stand on one line', (text: string) => text.replaceAll(/\s*\n\s*/gu, ' ')],
  [
    'lines stand four spaces in, as a code block',
    (text: string) => text.replaceAll(/^(?=\S)/gmu, '    '),
  ],
  ['items stand two spaces in', (text: string) => text.replaceAll(/^- /gmu, '  - ')],
])('it fails a features file whose %s', async (_case, edit) => {
  const currentSkill =
    '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

  const wringer = createDemoWringer();
  const fixture = buildLintFixture(wringer, currentSkill);

  const result = await resolveLintFindings({
    wringer,
    ...fixture,
    skillFiles: fixture.skillFiles.map((file) =>
      file.path === 'skill/references/features.md'
        ? { path: file.path, text: edit(file.text) }
        : file,
    ),
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result.failures).toStrictEqual([
    {
      check: 'feature-table',
      where: 'skill/references/features.md',
      problem: expect.stringContaining("The features file differs from the registry's features."),
    },
  ]);
});

test('it passes a features file whose long line a formatter wrapped', async () => {
  const currentSkill =
    '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

  const wringer = createDemoWringer();
  const fixture = buildLintFixture(wringer, currentSkill);

  const result = await resolveLintFindings({
    wringer,
    ...fixture,
    skillFiles: fixture.skillFiles.map((file) =>
      file.path === 'skill/references/features.md'
        ? { path: file.path, text: file.text.replace('Greet a visitor', 'Greet a\n  visitor') }
        : file,
    ),
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result).toStrictEqual({ failures: [], warnings: [] });
});

test.each([['>'], ['*'], ['+'], ['1.'], ['2)'], ['#'], ['```'], ['~~~'], ['<div>'], ['<!--']])(
  'it fails a features file whose summary is split before %s at the start of a line',
  async (token) => {
    const currentSkill =
      '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

    const wringer = createWringer({ name: 'tearoom' })
      .target('preview', { mode: 'attach', access: 'read-only', host: local() })
      .feature({ name: 'greet', summary: `Greet ${token} visitors`, area: 'Welcome' })
      .build();

    const fixture = buildLintFixture(wringer, currentSkill);

    const result = await resolveLintFindings({
      wringer,
      ...fixture,
      skillFiles: fixture.skillFiles.map((file) =>
        file.path === 'skill/references/features.md'
          ? { path: file.path, text: file.text.replace(`Greet ${token}`, `Greet\n${token}`) }
          : file,
      ),
      templateHash: 'sha256:0a1b2c3d4e5f',
    });

    expect(result.failures).toStrictEqual([
      {
        check: 'feature-table',
        where: 'skill/references/features.md',
        problem: expect.stringContaining("The features file differs from the registry's features."),
      },
    ]);
  },
);

test.each([['#tea'], ['<id>'], ['<b>warm</b>'], ['|'], ['===']])(
  'it passes a features file whose summary a formatter wrapped before %s',
  async (token) => {
    const currentSkill =
      '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

    const wringer = createWringer({ name: 'tearoom' })
      .target('preview', { mode: 'attach', access: 'read-only', host: local() })
      .feature({ name: 'greet', summary: `Greet ${token} visitors`, area: 'Welcome' })
      .build();

    const fixture = buildLintFixture(wringer, currentSkill);

    const result = await resolveLintFindings({
      wringer,
      ...fixture,
      skillFiles: fixture.skillFiles.map((file) =>
        file.path === 'skill/references/features.md'
          ? { path: file.path, text: file.text.replace(`Greet ${token}`, `Greet\n  ${token}`) }
          : file,
      ),
      templateHash: 'sha256:0a1b2c3d4e5f',
    });

    expect(result).toStrictEqual({ failures: [], warnings: [] });
  },
);

test('it passes an upgraded skill whose template example feature file is deleted', async () => {
  const templateSkill = await Bun.file(
    join(import.meta.dir, '..', '..', 'guide', 'template', 'verify', 'SKILL.md'),
  ).text();

  const wringer = createDemoWringer();
  const fixture = buildLintFixture(wringer, templateSkill);

  const result = await resolveLintFindings({
    wringer,
    ...fixture,
    templateHash: await readTemplateHash(),
  });

  expect(result).toStrictEqual({ failures: [], warnings: [] });
});

test('it fails an upgraded skill that keeps the template example feature file', async () => {
  const templateFolder = join(import.meta.dir, '..', '..', 'guide', 'template', 'verify');

  const [templateSkill, exampleFeature] = await Promise.all([
    Bun.file(join(templateFolder, 'SKILL.md')).text(),
    Bun.file(join(templateFolder, 'references', 'feature-add-item.md')).text(),
  ]);

  const wringer = createDemoWringer();

  const fixture = buildLintFixture(wringer, templateSkill, [
    { path: 'skill/references/feature-add-item.md', text: exampleFeature },
  ]);

  const result = await resolveLintFindings({
    wringer,
    ...fixture,
    templateHash: await readTemplateHash(),
  });

  expect(result.failures.filter((failure) => failure.check === 'feature-file')).toStrictEqual([
    {
      check: 'feature-file',
      where: 'skill/references/feature-add-item.md:1',
      problem:
        'The registry has no feature named add-item. Remove the file, or register the feature.',
    },
  ]);
});

test('it fails an upgraded skill that keeps the template example features file', async () => {
  const templateFolder = join(import.meta.dir, '..', '..', 'guide', 'template', 'verify');

  const [templateSkill, exampleFeatures] = await Promise.all([
    Bun.file(join(templateFolder, 'SKILL.md')).text(),
    Bun.file(join(templateFolder, 'references', 'features.md')).text(),
  ]);

  const wringer = createDemoWringer();
  const fixture = buildLintFixture(wringer, templateSkill);

  const result = await resolveLintFindings({
    wringer,
    ...fixture,
    skillFiles: fixture.skillFiles.map((file) =>
      file.path === 'skill/references/features.md'
        ? { path: file.path, text: exampleFeatures }
        : file,
    ),
    templateHash: await readTemplateHash(),
  });

  expect(result.failures).toStrictEqual([
    {
      check: 'feature-table',
      where: 'skill/references/features.md',
      problem: expect.stringContaining("The features file differs from the registry's features."),
    },
  ]);
});

test('it quotes a skill folder with a space in the command that writes the features file', async () => {
  const currentSkill =
    '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

  const wringer = createDemoWringer();
  const fixture = buildLintFixture(wringer, currentSkill, [], 'my skill');

  const result = await resolveLintFindings({
    wringer,
    ...fixture,
    skillFiles: fixture.skillFiles.filter((file) => !file.path.endsWith('references/features.md')),
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result.failures.map((failure) => failure.problem)).toStrictEqual([
    expect.stringContaining(
      "`bun verify features --markdown --get markdown > 'my skill/references/features.md'`",
    ),
  ]);
});
