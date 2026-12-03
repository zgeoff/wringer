import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { createWringer, local } from '@wringer/core';
import { readTemplateHash } from './lint-command/read-template-hash.ts';
import { resolveLintFailures } from './resolve-lint-failures.ts';
import { buildLintFixture } from './test-utils/build-lint-fixture.ts';
import { createCoverWringer } from './test-utils/create-cover-wringer.ts';
import { createDemoWringer } from './test-utils/create-demo-wringer.ts';

test('it returns no failure when every glob matches, every line parses and the template is current', async () => {
  const skill = [
    '---',
    'name: verify',
    'metadata:',
    '  wringer-template: sha256:0a1b2c3d4e5f',
    '  wringer-command: bun verify',
    '---',
    '',
    '```bash',
    'bun verify up',
    'bun verify action greet --name Wren --times 2',
    '```',
  ].join('\n');

  const wringer = createDemoWringer({ ignore: ['skill/**'] });

  const result = await resolveLintFailures({
    wringer,
    ...buildLintFixture(wringer, skill),
    registryFile: null,
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result).toStrictEqual({ commands: 3, failures: [] });
});

test.each([
  ['an integer', '3', 'a template version number, 3'],
  ['another hash', "'sha256:111111111111'", 'template sha256:111111111111'],
])(
  'it fails a skill whose `wringer-template` is %s, and the hint gives the new hash',
  async (_case, recorded, problem) => {
    const skill = `---\nmetadata:\n  wringer-template: ${recorded}\n  wringer-command: bun verify\n---\n`;
    const wringer = createDemoWringer({ ignore: ['skill/**'] });

    const result = await resolveLintFailures({
      wringer,
      ...buildLintFixture(wringer, skill),
      registryFile: null,
      templateHash: 'sha256:0a1b2c3d4e5f',
    });

    expect(result).toStrictEqual({
      commands: 1,
      failures: [
        {
          check: 'template',
          where: 'skill/SKILL.md',
          problem: expect.stringContaining(problem),
        },
      ],
    });

    expect(result.failures[0]?.problem).toContain('`bun verify guide template`');
    expect(result.failures[0]?.problem).toContain('`sha256:0a1b2c3d4e5f`');
  },
);

test('it fails a journey line whose arguments fail the command schema', async () => {
  const skill = [
    '---',
    'metadata:',
    '  wringer-template: sha256:0a1b2c3d4e5f',
    '  wringer-command: bun verify',
    '---',
    '```bash',
    'bun verify action greet --times 2',
    '```',
  ].join('\n');

  const wringer = createDemoWringer({ ignore: ['skill/**'] });

  const result = await resolveLintFailures({
    wringer,
    ...buildLintFixture(wringer, skill),
    registryFile: null,
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result).toStrictEqual({
    commands: 2,
    failures: [
      {
        check: 'journey',
        where: 'skill/SKILL.md:7',
        problem: expect.stringMatching(
          /^`bun verify action greet --times 2`: The arguments are not valid: name: /u,
        ),
      },
    ],
  });
});

test('it fails a journey line in a reference file of the skill', async () => {
  const skill =
    '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

  const reference = ['# Greeting', '', '```bash', 'bun verify wave', '```'].join('\n');
  const wringer = createDemoWringer({ ignore: ['skill/**'] });

  const result = await resolveLintFailures({
    wringer,
    ...buildLintFixture(wringer, skill, [
      { path: 'skill/references/greeting.md', text: reference },
    ]),
    registryFile: null,
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result).toStrictEqual({
    commands: 2,
    failures: [
      {
        check: 'journey',
        where: 'skill/references/greeting.md:4',
        problem: expect.stringMatching(/^`bun verify wave`: /u),
      },
    ],
  });
});

test('it fails a missing verify skill', async () => {
  const result = await resolveLintFailures({
    wringer: createDemoWringer(),
    files: ['src/greet.ts'],
    skillPath: 'skill/SKILL.md',
    registryFile: null,
    skillFiles: [],
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result).toStrictEqual({
    commands: 0,
    failures: [
      {
        check: 'feature-file',
        where: 'feature greeting',
        problem: expect.stringContaining('`references/feature-greeting.md`'),
      },
      { check: 'template', where: 'skill/SKILL.md', problem: 'The verify skill is missing.' },
    ],
  });
});

test.each([
  ['the `use` command', 'bun verify use --target nowhere'],
  ['a repo command', 'bun verify action greet --name Wren --target nowhere'],
])('it fails a journey line that names an unknown target in %s', async (_case, line) => {
  const skill = [
    '---',
    'metadata:',
    '  wringer-template: sha256:0a1b2c3d4e5f',
    '  wringer-command: bun verify',
    '---',
    '```bash',
    line,
    '```',
  ].join('\n');

  const wringer = createDemoWringer({ ignore: ['skill/**'] });

  const result = await resolveLintFailures({
    wringer,
    ...buildLintFixture(wringer, skill),
    registryFile: null,
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result).toStrictEqual({
    commands: 2,
    failures: [
      {
        check: 'journey',
        where: 'skill/SKILL.md:7',
        problem: `\`${line}\`: The repo has no target named nowhere.`,
      },
    ],
  });
});

test.each([
  ['a help request', 'bun verify --help'],
  ['a repo command whose own positional is named target', 'bun verify move kettle nowhere'],
])('it passes a journey line that is %s', async (_case, line) => {
  const skill = [
    '---',
    'metadata:',
    '  wringer-template: sha256:0a1b2c3d4e5f',
    '  wringer-command: bun verify',
    '---',
    '```bash',
    line,
    '```',
  ].join('\n');

  const wringer = createDemoWringer({ ignore: ['skill/**'] });

  const result = await resolveLintFailures({
    wringer,
    ...buildLintFixture(wringer, skill),
    registryFile: null,
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result).toStrictEqual({ commands: 2, failures: [] });
});

test('it fails a journey line whose repo command names an unknown feature', async () => {
  const skill = [
    '---',
    'metadata:',
    '  wringer-template: sha256:0a1b2c3d4e5f',
    '  wringer-command: bun verify',
    '---',
    '```bash',
    'bun verify action greet --name Wren --feature farewell',
    '```',
  ].join('\n');

  const wringer = createDemoWringer({ ignore: ['skill/**'] });

  const result = await resolveLintFailures({
    wringer,
    ...buildLintFixture(wringer, skill),
    registryFile: null,
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result).toStrictEqual({
    commands: 2,
    failures: [
      {
        check: 'journey',
        where: 'skill/SKILL.md:7',
        problem:
          '`bun verify action greet --name Wren --feature farewell`: The feature map has no feature named farewell.',
      },
    ],
  });
});

test('it fails a journey line with an unclosed quote', async () => {
  const skill = [
    '---',
    'metadata:',
    '  wringer-template: sha256:0a1b2c3d4e5f',
    '  wringer-command: bun verify',
    '---',
    '```bash',
    "bun verify action greet --name 'Wren",
    '```',
  ].join('\n');

  const wringer = createDemoWringer({ ignore: ['skill/**'] });

  const result = await resolveLintFailures({
    wringer,
    ...buildLintFixture(wringer, skill),
    registryFile: null,
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result).toStrictEqual({
    commands: 2,
    failures: [
      {
        check: 'journey',
        where: 'skill/SKILL.md:7',
        problem: "`bun verify action greet --name 'Wren`: The line has an unclosed quote.",
      },
    ],
  });
});

test('it fails a journey line with a placeholder, and the problem says how to write it', async () => {
  const skill = [
    '---',
    'metadata:',
    '  wringer-template: sha256:0a1b2c3d4e5f',
    '  wringer-command: bun verify',
    '---',
    '```bash',
    'bun verify action greet --name <name>',
    '```',
  ].join('\n');

  const wringer = createDemoWringer({ ignore: ['skill/**'] });

  const result = await resolveLintFailures({
    wringer,
    ...buildLintFixture(wringer, skill),
    registryFile: null,
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result).toStrictEqual({
    commands: 2,
    failures: [
      {
        check: 'journey',
        where: 'skill/SKILL.md:7',
        problem:
          '`bun verify action greet --name <name>`: The shell reads `<name>` as a redirect. Write the line as a command that runs as written, or move a command with a placeholder into inline code.',
      },
    ],
  });
});

test('it fails a registry file that only an ignore glob matches', async () => {
  const wringer = createCoverWringer({ ignore: ['verify/**', 'skill/**'] });

  const result = await resolveLintFailures({
    wringer,
    ...buildLintFixture(
      wringer,
      '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n',
    ),
    files: [
      'src/cart.ts',
      'verify/registry.ts',
      'skill/SKILL.md',
      'skill/references/feature-cart.md',
    ],
    registryFile: 'verify/registry.ts',
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result.failures).toStrictEqual([
    {
      check: 'registry',
      where: 'verify/registry.ts',
      problem:
        'No shared glob and no feature `paths` glob matches the registry file, so a change to it leaves every verdict standing. Add the file to `.shared()`.',
    },
  ]);
});

test.each([
  ['a shared glob', { shared: ['verify/**'] }, 'verify/registry.ts'],
  ['a feature glob', { paths: ['verify/**', 'src/**'] }, 'verify/registry.ts'],
])('it passes a registry file that %s matches', async (_case, options, registryFile) => {
  const wringer = createCoverWringer({ ...options, ignore: ['skill/**'] });

  const result = await resolveLintFailures({
    wringer,
    ...buildLintFixture(
      wringer,
      '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n',
    ),
    files: ['src/cart.ts', registryFile, 'skill/SKILL.md', 'skill/references/feature-cart.md'],
    registryFile,
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result.failures).toStrictEqual([]);
});

test('it fails a target that uploads its evidence when the registry has no upload hook', async () => {
  const wringer = createWringer({ name: 'demo' })
    .target('preview', { mode: 'attach', access: 'read-only', evidence: 'upload', host: local() })
    .ignore('src/**', 'skill/**')
    .build();

  const result = await resolveLintFailures({
    wringer,
    ...buildLintFixture(
      wringer,
      '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n',
    ),
    registryFile: null,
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
    .ignore('src/**', 'skill/**')
    .build();

  const result = await resolveLintFailures({
    wringer,
    ...buildLintFixture(
      wringer,
      '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n',
    ),
    registryFile: null,
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result.failures).toStrictEqual([]);
});

test('it fails a feature with no feature file', async () => {
  const currentSkill =
    '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

  const wringer = createDemoWringer({ ignore: ['skill/**'] });
  const fixture = buildLintFixture(wringer, currentSkill);

  const result = await resolveLintFailures({
    wringer,
    ...fixture,
    files: fixture.files.filter((file) => !file.endsWith('feature-greeting.md')),
    skillFiles: fixture.skillFiles.filter((file) => !file.path.endsWith('feature-greeting.md')),
    registryFile: null,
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

  const wringer = createDemoWringer({ ignore: ['skill/**'] });

  const result = await resolveLintFailures({
    wringer,
    ...buildLintFixture(wringer, currentSkill, [
      {
        path: 'skill/references/feature-farewell.md',
        text: '# farewell\n',
      },
    ]),
    registryFile: null,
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
])('it fails a feature file when %s', async (_case, text, where, problem) => {
  const currentSkill =
    '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

  const wringer = createDemoWringer({ ignore: ['skill/**'] });
  const fixture = buildLintFixture(wringer, currentSkill);

  const result = await resolveLintFailures({
    wringer,
    ...fixture,
    skillFiles: fixture.skillFiles.map((file) =>
      file.path.endsWith('feature-greeting.md') ? { path: file.path, text } : file,
    ),
    registryFile: null,
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result.failures).toStrictEqual([
    {
      check: 'feature-file',
      where: `skill/references/feature-${where}`,
      problem: expect.stringContaining(problem),
    },
  ]);
});

test.each([
  [
    'a call that the parser refuses, inside $(…)',
    'N=$(bun verify action greet --nmae Wren --get greeting)',
    expect.stringContaining('`bun verify action greet --nmae Wren --get greeting`:'),
  ],
  [
    'a call that fails the schema after ||',
    'false || bun verify tilt --degrees many',
    expect.stringContaining('`bun verify tilt --degrees many`:'),
  ],
  [
    'a call in a pipeline that runs up',
    'bun verify up | cat',
    '`bun verify up`: A journey never runs `up`. Run it by hand, before or after `journey run`.',
  ],
  [
    'a call that runs done',
    'bun verify done',
    '`bun verify done`: A journey never runs `done`. Run it by hand, before or after `journey run`.',
  ],
  [
    'a call that runs another journey',
    'bun verify journey run greeting',
    '`bun verify journey run greeting`: A journey never runs `journey run`. Run it by hand, before or after `journey run`.',
  ],
  [
    'a call that sets the target with use',
    'bun verify use --target prod',
    '`bun verify use --target prod`: A journey never sets the target. Run `use --target` by hand, before `journey run`.',
  ],
  [
    'a call that sets the global target',
    'bun verify status --target prod',
    '`bun verify status --target prod`: A journey never sets the target. Run `use --target` by hand, before `journey run`.',
  ],
  [
    'set +e',
    'set +e',
    '`set +e` turns off the stop at the first failure, so a later failure goes unseen.',
  ],
  [
    'a call followed by || true',
    'bun verify status || true',
    expect.stringContaining('`|| true` after a CLI call hides its failure'),
  ],
  [
    'a call in $(…) followed by || :',
    'N=$(bun verify status --get target) || :',
    expect.stringContaining('`|| :` after a CLI call hides its failure'),
  ],
  [
    'an export that assigns $(…)',
    'export N=$(bun verify status --get target)',
    expect.stringContaining('`export` with `$(…)` takes its own exit status'),
  ],
  [
    'a --get path that fails to parse',
    'N=$(bun verify status --get "rows[x]")',
    expect.stringContaining('`bun verify status --get "rows[x]"`:'),
  ],
  [
    'an --expect-data value that is no JSON',
    "bun verify status --expect-data '{target:'",
    expect.stringContaining("`bun verify status --expect-data '{target:'`:"),
  ],
  [
    'a line bash cannot parse',
    'if true; then bun verify status',
    "bash cannot parse the journey: expected 'fi' to close 'if'.",
  ],
  [
    'a call behind command that runs down',
    'command bun verify down',
    '`bun verify down`: A journey never runs `down`. Run it by hand, before or after `journey run`.',
  ],
  [
    'a call behind env, with a flag and an assignment, that runs down',
    'env -u HOME SHELF=top bun verify down',
    '`bun verify down`: A journey never runs `down`. Run it by hand, before or after `journey run`.',
  ],
  [
    'a call behind exec that runs down',
    'exec bun verify down',
    '`bun verify down`: A journey never runs `down`. Run it by hand, before or after `journey run`.',
  ],
  [
    'a call behind nice that runs down',
    'nice -n 5 bun verify down',
    '`bun verify down`: A journey never runs `down`. Run it by hand, before or after `journey run`.',
  ],
  [
    'a call behind time that runs down',
    'time bun verify down',
    '`bun verify down`: A journey never runs `down`. Run it by hand, before or after `journey run`.',
  ],
  [
    'a call that runs down after a global flag',
    'bun verify --json down',
    '`bun verify --json down`: A journey never runs `down`. Run it by hand, before or after `journey run`.',
  ],
  ['bash -c', "bash -c 'bun verify down'", expect.stringContaining('`bash -c`')],
  [
    'sh reading its script from a heredoc',
    "sh <<'EOF'\nbun verify down\nEOF",
    expect.stringContaining('`sh`'),
  ],
  ['eval', 'eval "bun verify down"', expect.stringContaining('`eval`')],
  [
    'a call on the left of &&',
    'bun verify status && echo ok',
    expect.stringContaining('on the left of `&&`'),
  ],
  [
    'an export of a quoted assignment of $(…)',
    'export "N=$(bun verify status --get target)"',
    expect.stringContaining('`export` with `$(…)` takes its own exit status'),
  ],
  [
    'a call followed by || : with a redirect',
    'bun verify status || : >/dev/null',
    expect.stringContaining('`|| :` after a CLI call hides its failure'),
  ],
  [
    'a call followed by || true with an argument',
    'bun verify status || true ignored',
    expect.stringContaining('`|| true` after a CLI call hides its failure'),
  ],
  ['set +o errexit', 'set +o errexit', expect.stringContaining('`set +o errexit` turns off')],
  ['set +o pipefail', 'set +o pipefail', expect.stringContaining('`set +o pipefail`')],
])('it fails a journey with %s, at its line', async (_case, line, problem) => {
  const wringer = createDemoWringer({ ignore: ['skill/**'] });

  const fixture = buildLintFixture(
    wringer,
    '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n',
  );

  const result = await resolveLintFailures({
    wringer,
    ...fixture,
    skillFiles: fixture.skillFiles.map((file) =>
      file.path.endsWith('feature-greeting.md')
        ? {
            path: file.path,
            text: `# greeting\n\n## Journey\n\n\`\`\`bash\nbun verify use --feature greeting\n${line}\n\`\`\`\n\n## End state\n\n- Done.\n`,
          }
        : file,
    ),
    registryFile: null,
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result.failures).toStrictEqual([
    { check: 'journey', where: 'skill/references/feature-greeting.md:7', problem },
  ]);
});

test('it passes a journey whose quoted variables fill a number flag, a positional and a JSON check', async () => {
  const wringer = createDemoWringer({ ignore: ['skill/**'] });

  const fixture = buildLintFixture(
    wringer,
    '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n',
  );

  const result = await resolveLintFailures({
    wringer,
    ...fixture,
    skillFiles: fixture.skillFiles.map((file) =>
      file.path.endsWith('feature-greeting.md')
        ? {
            path: file.path,
            text: [
              '# greeting',
              '',
              '## Journey',
              '',
              '```bash',
              'bun verify use --feature greeting',
              'TIMES=$(bun verify action greet --name Wren --get greeting | wc -w)',
              [
                'bun verify action greet --name "$NAME" --times "$',
                '{TIMES}" --expect-data "$EXPECTED"',
              ].join(''),
              'bun verify lean "$DEGREES" \\',
              '  --timeout-ms "$WAIT"',
              'cat <<EOF',
              '$(bun verify status)',
              'EOF',
              '```',
              '',
              '## End state',
              '',
              '- Done.',
            ].join('\n'),
          }
        : file,
    ),
    registryFile: null,
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect({ failures: result.failures, commands: result.commands }).toStrictEqual({
    failures: [],
    commands: 5,
  });
});

test('it fails a features file that an edit changed, and a missing one', async () => {
  const currentSkill =
    '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

  const wringer = createDemoWringer({ ignore: ['skill/**'] });
  const fixture = buildLintFixture(wringer, currentSkill);

  const edited = await resolveLintFailures({
    wringer,
    ...fixture,
    skillFiles: fixture.skillFiles.map((file) =>
      file.path === 'skill/references/features.md'
        ? { path: file.path, text: file.text.replace('Greet a visitor', 'Greet someone') }
        : file,
    ),
    registryFile: null,
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  const missing = await resolveLintFailures({
    wringer,
    ...fixture,
    skillFiles: fixture.skillFiles.filter((file) => file.path !== 'skill/references/features.md'),
    registryFile: null,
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

test('it passes a features file that a formatter padded', async () => {
  const currentSkill =
    '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

  const wringer = createDemoWringer({ ignore: ['skill/**'] });
  const fixture = buildLintFixture(wringer, currentSkill);

  const result = await resolveLintFailures({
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
    registryFile: null,
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result.failures).toStrictEqual([]);
});

test.each([
  ['an ignore glob', { ignore: ['skill/**', 'docs/**'] }, 'ignore'],
  ['a shared glob', { shared: ['package.json'] }, 'shared'],
])('it fails %s that matches no file', async (_case, options, where) => {
  const currentSkill =
    '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

  const wringer = createCoverWringer({ ignore: ['skill/**'], ...options });

  const result = await resolveLintFailures({
    wringer,
    ...buildLintFixture(wringer, currentSkill),
    registryFile: null,
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result.failures).toStrictEqual([
    {
      check: 'paths',
      where,
      problem: expect.stringMatching(
        /^The glob `[^`]+` matches no file\. Write it relative to the repo root/u,
      ),
    },
  ]);
});

test('it fails a file that no feature, shared or ignore glob matches', async () => {
  const currentSkill =
    '---\nmetadata:\n  wringer-template: sha256:0a1b2c3d4e5f\n  wringer-command: bun verify\n---\n';

  const wringer = createDemoWringer({ ignore: ['skill/**'] });
  const fixture = buildLintFixture(wringer, currentSkill);

  const result = await resolveLintFailures({
    wringer,
    ...fixture,
    files: [...fixture.files, 'config/app.toml'],
    registryFile: null,
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result.failures).toStrictEqual([
    { check: 'unclaimed', where: 'config/app.toml', problem: expect.stringContaining('.ignore()') },
  ]);
});

// The state a repo reaches after step 7 of "Upgrade the template" in guide/maintain.md: the
// template's SKILL.md with the repo's features file and feature files.
test('it passes an upgraded skill whose template example feature file is deleted', async () => {
  const templateSkill = await Bun.file(
    join(import.meta.dir, '..', 'guide', 'template', 'verify', 'SKILL.md'),
  ).text();

  const wringer = createDemoWringer();
  const fixture = buildLintFixture(wringer, templateSkill);

  const result = await resolveLintFailures({
    wringer,
    ...fixture,
    files: ['src/greet.ts'],
    registryFile: null,
    templateHash: await readTemplateHash(),
  });

  expect(result.failures).toStrictEqual([]);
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

  const result = await resolveLintFailures({
    wringer,
    ...fixture,
    files: ['src/greet.ts'],
    registryFile: null,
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
  const templateFolder = join(import.meta.dir, '..', 'guide', 'template', 'verify');

  const [templateSkill, exampleFeatures] = await Promise.all([
    Bun.file(join(templateFolder, 'SKILL.md')).text(),
    Bun.file(join(templateFolder, 'references', 'features.md')).text(),
  ]);

  const wringer = createDemoWringer();
  const fixture = buildLintFixture(wringer, templateSkill);

  const result = await resolveLintFailures({
    wringer,
    ...fixture,
    skillFiles: fixture.skillFiles.map((file) =>
      file.path === 'skill/references/features.md'
        ? { path: file.path, text: exampleFeatures }
        : file,
    ),
    files: ['src/greet.ts'],
    registryFile: null,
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

  const wringer = createDemoWringer({ ignore: ['my skill/**'] });
  const fixture = buildLintFixture(wringer, currentSkill, [], 'my skill');

  const result = await resolveLintFailures({
    wringer,
    ...fixture,
    skillFiles: fixture.skillFiles.filter((file) => !file.path.endsWith('references/features.md')),
    registryFile: null,
    templateHash: 'sha256:0a1b2c3d4e5f',
  });

  expect(result.failures.map((failure) => failure.problem)).toStrictEqual([
    expect.stringContaining(
      "`bun verify features --markdown --get markdown > 'my skill/references/features.md'`",
    ),
  ]);
});
