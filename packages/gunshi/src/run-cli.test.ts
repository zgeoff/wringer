import { expect, onTestFinished, test } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  createNodePullRequestHost,
  createNodeRepoHost,
  createRepoState,
  createWringer,
  envelopeSchema,
  exitCodeFor,
  local,
  makeProcessSupervisorPort,
  runIDSchema,
  supervisorCommandName,
} from '@wringer/core';
import type { Wringer } from '@wringer/core';
import { createTestRepo } from '@wringer/core/test-utils/create-test-repo.ts';
import { parsePublishedEnvelope } from '@wringer/core/test-utils/parse-published-envelope.ts';
import { z } from 'zod';
import { readRepoRoot } from './read-repo-root.ts';
import { runCLI } from './run-cli.ts';
import { createDemoWringer } from './test-utils/create-demo-wringer.ts';

async function setupTest() {
  const repo = await createTestRepo();

  const wringer = createDemoWringer();
  const written: string[] = [];
  const writtenToStderr: string[] = [];
  const supervised: (readonly string[])[] = [];
  const selfCommand = [process.execPath, join(import.meta.dir, 'test-utils', 'demo-cli.ts')];

  const runOn = async (
    registry: Wringer,
    argv: readonly string[],
    cwd = repo.root,
    env: Readonly<Record<string, string>> = {},
  ) => {
    const exitCode = await runCLI(registry, {
      argv,
      cwd,
      env,
      writeStdout: (text) => {
        written.push(text);
      },
      writeStderr: (text) => {
        writtenToStderr.push(text);
      },
      readRepoRoot,
      openRepo: (root) => ({
        state: createRepoState(root, registry.stateDir),
        repoHost: createNodeRepoHost(),
        pullRequests: createNodePullRequestHost(root),
        supervisor: makeProcessSupervisorPort({ selfCommand, root, stateDir: registry.stateDir }),
      }),
      runSupervisor: (_wringer, supervisorArgv) => {
        supervised.push(supervisorArgv);

        return Promise.resolve();
      },
    });

    return {
      exitCode,
      stdout: written.splice(0).join(''),
      stderr: writtenToStderr.splice(0).join(''),
    };
  };

  const run = (argv: readonly string[], cwd?: string, env?: Readonly<Record<string, string>>) =>
    runOn(wringer, argv, cwd, env);

  // `attach` starts a real supervisor process, which `detach` must stop before the folder goes.
  onTestFinished(async () => {
    await run(['detach', '--target', 'prod']);

    repo.remove();
  });

  const state = createRepoState(repo.root, wringer.stateDir);

  return {
    root: repo.root,
    supervised,
    run,

    // Runs the CLI of another registry in the same repo.
    runOn,
    readTargetEvents: async (target: string) => {
      const pointers = await state.readPointers();

      return state.readRunEvents(runIDSchema.parse(pointers.currentRun[target]));
    },
    parseEnvelope: (text: string) => envelopeSchema.parse(JSON.parse(text)),

    // A file where the payload folder goes makes the folder impossible to create.
    blockPayloadFolder: () =>
      writeFile(join(repo.root, wringer.stateDir, 'payloads'), 'not a folder\n'),
  };
}

test.each([-1, -(2 ** 53)])(
  'it keeps an issue with the path index %p valid against both published envelope schemas',
  async (index) => {
    const ctx = await setupTest();

    const args = z
      .strictObject({ samples: z.array(z.number()) })
      .refine(() => false, { path: ['samples', index], error: 'Sample index is out of bounds' });

    const registry = createWringer({ name: 'shop' })
      .target('local', { mode: 'attach', access: 'read-write', host: local() })
      .command({
        path: ['shelf', 'sample'],
        summary: 'Sample the shelf',
        args,
        data: z.strictObject({}),
        run: () => Promise.resolve({}),
      })
      .build();

    await ctx.runOn(registry, ['attach', '--target', 'local']);

    const result = await ctx.runOn(registry, ['shelf', 'sample', '--samples', '1']);

    await ctx.runOn(registry, ['detach', '--target', 'local']);

    const issues = ctx.parseEnvelope(result.stdout).error?.issues ?? [];

    expect({
      paths: issues.map((issue) => issue.path),
      published: parsePublishedEnvelope(result.stdout),
    }).toStrictEqual({ paths: [[index]], published: { valid: true, errors: [] } });
  },
);

test('it logs nothing to the run for a call that fails to parse', async () => {
  const ctx = await setupTest();

  await ctx.run(['attach', '--target', 'prod']);

  const before = await ctx.readTargetEvents('prod');

  await ctx.run(['label', 'top', 'jar', '--not-a-flag'], ctx.root, { WRINGER_TARGET: 'prod' });

  const after = await ctx.readTargetEvents('prod');

  expect(after).toStrictEqual(before);
});

test('it prints one JSON envelope that parses against the published schema', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['status']);

  expect({ exitCode: result.exitCode, check: parsePublishedEnvelope(result.stdout) }).toStrictEqual(
    { exitCode: 0, check: { valid: true, errors: [] } },
  );
});

test('it passes the flags a command declares to the command', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['use', '--feature', 'greeting']);

  const envelope = ctx.parseEnvelope(result.stdout);

  expect({ exitCode: result.exitCode, feature: envelope.data }).toStrictEqual({
    exitCode: 0,
    feature: { target: null, feature: 'greeting', cursors: {} },
  });
});

test('it assigns the words after the command to its positionals in order', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['label', 'shelf-a', 'apple', '--label', 'ripe']);

  const envelope = ctx.parseEnvelope(result.stdout);

  expect({ exitCode: result.exitCode, data: envelope.data }).toStrictEqual({
    exitCode: 0,
    data: { shelf: 'shelf-a', item: 'apple', label: 'ripe', finish: 'matte' },
  });
});

test('it assigns the words in order to positionals when one is named after a global flag', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['move', 'apple', 'shelf-b']);

  const envelope = ctx.parseEnvelope(result.stdout);

  expect({ exitCode: result.exitCode, data: envelope.data }).toStrictEqual({
    exitCode: 0,
    data: { item: 'apple', target: 'shelf-b' },
  });
});

test('it passes an empty string flag to the command as an empty string', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['label', 'shelf-a', 'apple', '--label', '']);

  const envelope = ctx.parseEnvelope(result.stdout);

  expect(envelope.data).toStrictEqual({
    shelf: 'shelf-a',
    item: 'apple',
    label: '',
    finish: 'matte',
  });
});

test('it passes an empty string enum flag to the command as an empty string', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['label', 'shelf-a', 'apple', '--finish', '']);

  const envelope = ctx.parseEnvelope(result.stdout);

  expect(envelope.data).toStrictEqual({
    shelf: 'shelf-a',
    item: 'apple',
    label: 'sample',
    finish: '',
  });
});

test('it names only the command in a failure envelope, never its argument values', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['label', 'shelf-a', 'secret-item', '--colour', 'red']);

  const envelope = ctx.parseEnvelope(result.stdout);

  expect({ command: envelope.command, code: envelope.error?.code }).toStrictEqual({
    command: 'label',
    code: 'usage',
  });
});

test('it names the nested command gunshi resolved in a flag error envelope', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['action', 'greet', '--name', 'Ines', '--times', 'two']);

  expect(ctx.parseEnvelope(result.stdout).command).toBe('action.greet');
});

test.each([
  { argv: ['status', '-hh=false'], flags: ['-hh'] },
  { argv: ['status', '-hv=false'], flags: ['-hv'] },
  { argv: ['status', '-hh-false'], flags: ['-hh-false'] },
  { argv: ['status', '-h0=false'], flags: ['-h0'] },
  { argv: ['status', '--help=false', '--version=false'], flags: ['--help', '--version'] },
])('it refuses $argv before dispatch and reports each valued built-in flag', async (row) => {
  const ctx = await setupTest();
  const result = await ctx.run(row.argv);

  expect({
    exitCode: result.exitCode,
    flags: ctx.parseEnvelope(result.stdout).error?.issues?.map((issue) => issue.flag),
  }).toStrictEqual({ exitCode: 2, flags: [...row.flags] });
});

test('it names the command in the envelope of a value given to --help', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['status', '--help=false']);

  expect(ctx.parseEnvelope(result.stdout).command).toBe('status');
});

test('it names the flag of a line whose command gunshi cannot find', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['nosuch', '--x']);

  const issues = ctx.parseEnvelope(result.stdout).error?.issues;

  expect(issues).toContainEqual({
    flag: '--x',
    message: 'The command takes no such flag.',
  });
});

test.each([
  {
    path: 'a missing required flag',
    argv: ['tilt'],
    hint: 'Run `demo tilt --help` to see its arguments.',
    issues: [{ flag: '--degrees', message: 'Invalid input: expected number, received undefined' }],
  },
  {
    path: 'a single flag given twice',
    argv: ['action', 'greet', '--name', 'Ines', '--name', 'Odo'],
    hint: 'Run `demo action greet --help` to see its arguments.',
    issues: [
      { flag: '--name', message: 'Give it once. Only a flag that takes a list can repeat.' },
    ],
  },
  {
    path: 'a global flag given twice',
    argv: ['status', '--feature', 'restock', '--feature', 'returns'],
    hint: 'Run `demo status --help` to see its arguments.',
    issues: [
      { flag: '--feature', message: 'Give it once. Only a flag that takes a list can repeat.' },
    ],
  },
  {
    path: 'a boolean flag given both ways',
    argv: ['action', 'greet', '--name', 'Ines', '--loud', '--no-loud'],
    hint: 'Run `demo action greet --help` to see its arguments.',
    issues: [
      { flag: '--no-loud', message: 'Give it once. Only a flag that takes a list can repeat.' },
    ],
  },
  {
    path: 'a value flag with no value',
    argv: ['label', 'shelf-a', 'apple', '--label'],
    hint: 'Run `demo label --help` to see its arguments.',
    issues: [
      {
        flag: '--label',
        message: "Give it a value. Write `''` after it to pass an empty value.",
      },
    ],
  },
  {
    path: 'text given to a number flag',
    argv: ['action', 'greet', '--name', 'Ines', '--times', 'two'],
    hint: 'Run `demo action greet --help` to see its arguments.',
    issues: [{ flag: '--times', message: 'Give it a number, not `two`.' }],
  },
  {
    path: 'an unknown flag',
    argv: ['status', '--colour', 'red'],
    hint: 'Run `demo status --help` to see its arguments.',
    issues: [{ flag: '--colour', message: 'The command takes no such flag.' }],
  },
  {
    path: 'a missing positional',
    argv: ['label', 'shelf-a'],
    hint: 'Run `demo label --help` to see its arguments.',
    issues: [
      { positional: 'item', message: 'Give this positional argument, as a word with no flag.' },
    ],
  },
  {
    path: 'a nested field the schema refuses',
    argv: ['ship', '--mode', 'post', '--address', '{"street":1,"town":"Hollin"}'],
    hint: 'Run `demo ship --help` to see its arguments.',
    issues: [
      {
        flag: '--address',
        path: ['street'],
        message: 'Invalid input: expected string, received number',
      },
    ],
  },
  {
    path: 'a word the command takes no argument for',
    argv: ['down', 'prod'],
    hint: 'Run `demo down --help` to see its arguments.',
    issues: [{ message: 'The command takes no argument `prod`.' }],
  },
  {
    path: 'an enum flag outside its choices',
    argv: ['label', 'shelf-a', 'apple', '--finish', 'satin'],
    hint: 'Run `demo label --help` to see its arguments.',
    issues: [{ flag: '--finish', message: "Give it one of `''`, `matte`, `gloss`, not `satin`." }],
  },
  {
    path: 'an empty --target',
    argv: ['down', '--target', ''],
    hint: 'Run `demo down --help` to see its arguments.',
    issues: [{ flag: '--target', message: 'Give it the name of a target, not an empty value.' }],
  },
  {
    path: 'an empty --feature',
    argv: ['status', '--feature', ''],
    hint: 'Run `demo status --help` to see its arguments.',
    issues: [{ flag: '--feature', message: 'Give it the name of a feature, not an empty value.' }],
  },
  {
    path: 'a boolean flag given a value',
    argv: ['action', 'greet', '--name', 'Ines', '--loud=false'],
    hint: 'Run `demo action greet --help` to see its arguments.',
    issues: [
      {
        flag: '--loud',
        message: 'It takes no value. Write `--loud` to turn it on, or `--no-loud` to turn it off.',
      },
    ],
  },
  {
    path: 'a boolean flag given text',
    argv: ['action', 'greet', '--name', 'Ines', '--loud=maybe'],
    hint: 'Run `demo action greet --help` to see its arguments.',
    issues: [
      {
        flag: '--loud',
        message: 'It takes no value. Write `--loud` to turn it on, or `--no-loud` to turn it off.',
      },
    ],
  },
  {
    path: 'a negated boolean flag given a value',
    argv: ['action', 'greet', '--name', 'Ines', '--no-loud=true'],
    hint: 'Run `demo action greet --help` to see its arguments.',
    issues: [
      {
        flag: '--no-loud',
        message: 'It takes no value. Write `--loud` to turn it on, or `--no-loud` to turn it off.',
      },
    ],
  },
  {
    path: 'a format flag given a value',
    argv: ['status', '--brief=false'],
    hint: 'Run `demo status --help` to see its arguments.',
    issues: [
      {
        flag: '--brief',
        message:
          'It takes no value. Write `--brief` to turn it on, or `--no-brief` to turn it off.',
      },
    ],
  },
  {
    path: 'a negative value given apart from its flag',
    argv: ['tilt', '--degrees', '-15'],
    hint: 'Run `demo tilt --help` to see its arguments.',
    issues: [
      {
        flag: '--degrees',
        message: 'Give it a number. Write `--degrees=-15` to pass that value.',
      },
    ],
  },
  {
    path: 'an unknown command',
    argv: ['teleport'],
    hint: 'Run `demo --help` to list the commands.',
    issues: [{ message: 'Command not found: teleport.' }],
  },
  {
    path: 'a value given to --help',
    argv: ['status', '--help=false'],
    hint: null,
    issues: [{ flag: '--help', message: 'It takes no value. Write the flag alone.' }],
  },
])('it answers $path with exit code 2 and one issue in the usage envelope', async (row) => {
  const ctx = await setupTest();
  const result = await ctx.run(row.argv);

  const envelope = ctx.parseEnvelope(result.stdout);

  const actual: unknown = {
    exitCode: result.exitCode,
    ok: envelope.ok,
    error: envelope.error,
  };

  expect(actual).toStrictEqual({
    exitCode: 2,
    ok: false,
    error: {
      code: 'usage',
      message: expect.stringContaining(row.issues[0]?.message ?? ''),
      hint: row.hint,
      issues: row.issues,
    },
  });
});

test.each([
  {
    path: 'a missing required flag',
    argv: ['tilt'],
    text: 'tilt failed (usage):\n--degrees: Invalid input: expected number, received undefined\nhint: Run `demo tilt --help` to see its arguments.\n',
  },
  {
    path: 'a single flag given twice',
    argv: ['action', 'greet', '--name', 'Ines', '--name', 'Odo'],
    text: 'action.greet failed (usage):\n--name: Give it once. Only a flag that takes a list can repeat.\nhint: Run `demo action greet --help` to see its arguments.\n',
  },
  {
    path: 'a value flag with no value',
    argv: ['label', 'shelf-a', 'apple', '--label'],
    text: "label failed (usage):\n--label: Give it a value. Write `''` after it to pass an empty value.\nhint: Run `demo label --help` to see its arguments.\n",
  },
  {
    path: 'text given to a number flag',
    argv: ['action', 'greet', '--name', 'Ines', '--times', 'two'],
    text: 'action.greet failed (usage):\n--times: Give it a number, not `two`.\nhint: Run `demo action greet --help` to see its arguments.\n',
  },
  {
    path: 'an unknown flag',
    argv: ['status', '--colour', 'red'],
    text: 'status failed (usage):\n--colour: The command takes no such flag.\nhint: Run `demo status --help` to see its arguments.\n',
  },
  {
    path: 'a missing positional',
    argv: ['label', 'shelf-a'],
    text: 'label failed (usage):\n<item>: Give this positional argument, as a word with no flag.\nhint: Run `demo label --help` to see its arguments.\n',
  },
  {
    path: 'a nested field the schema refuses',
    argv: ['ship', '--mode', 'post', '--address', '{"street":1,"town":"Hollin"}'],
    text: 'ship failed (usage):\n--address at street: Invalid input: expected string, received number\nhint: Run `demo ship --help` to see its arguments.\n',
  },
  {
    path: 'a word the command takes no argument for',
    argv: ['down', 'prod'],
    text: 'down failed (usage):\nThe command takes no argument `prod`.\nhint: Run `demo down --help` to see its arguments.\n',
  },
  {
    path: 'three problems at once',
    argv: ['label', 'shelf-a', 'apple', '--finish', 'satin', '--colour=red', '--label'],
    text: "label failed (usage):\n--label: Give it a value. Write `''` after it to pass an empty value.\n--finish: Give it one of `''`, `matte`, `gloss`, not `satin`.\n--colour: The command takes no such flag.\nhint: Run `demo label --help` to see its arguments.\n",
  },
])('it prints each issue of $path on its own line with --human', async (row) => {
  const ctx = await setupTest();
  const result = await ctx.run([...row.argv, '--human']);

  expect(result).toStrictEqual({ exitCode: 2, stdout: row.text, stderr: '' });
});

test('it counts the issues in the message of a line with several problems', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['ship', '--mode', 'post', '--counter', 'east']);

  expect(ctx.parseEnvelope(result.stdout).error).toStrictEqual({
    code: 'usage',
    message: 'The command line has 2 problems.',
    hint: 'Run `demo ship --help` to see its arguments.',
    issues: [
      { flag: '--address', message: 'Invalid input: expected object, received undefined' },
      { message: 'Unrecognized key: "counter"' },
    ],
  });
});

test('it prints each issue of a line with several problems with --brief', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['ship', '--mode', 'post', '--counter', 'east', '--brief']);

  expect(result.stdout).toBe(
    'ship ok=false error.code=usage error.message=The command line has 2 problems. error.issue=--address: Invalid input: expected object, received undefined error.issue=Unrecognized key: "counter" evidence=0\n',
  );
});

test('it answers no command with a usage envelope that names the help', async () => {
  const ctx = await setupTest();
  const result = await ctx.run([]);

  expect({
    exitCode: result.exitCode,
    error: ctx.parseEnvelope(result.stdout).error,
  }).toStrictEqual({
    exitCode: 2,
    error: {
      code: 'usage',
      message: 'Name a command.',
      hint: 'Run `demo --help` to list them.',
      issues: [{ message: 'The line names no command. Write one after the program name.' }],
    },
  });
});

test('it keeps a global flag out of the arguments of a command', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['bin', '--target', 'local', '--timeout-ms', '500']);

  expect({ exitCode: result.exitCode, data: ctx.parseEnvelope(result.stdout).data }).toStrictEqual({
    exitCode: 0,
    data: {},
  });
});

test.each([['--help'], ['--version']])('it prints %s as text at the root', async (flag) => {
  const ctx = await setupTest();
  const result = await ctx.run([flag]);

  expect({
    exitCode: result.exitCode,
    isJSON: result.stdout.trimStart().startsWith('{'),
  }).toStrictEqual({ exitCode: 0, isJSON: false });
});

test('it lists the commands in the help of the root', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['--help']);

  expect(result.stdout).toStartWith('USAGE:\n  demo [COMMANDS] [OPTIONS]\n');
});

test.each([
  { argv: ['status', '--json'], command: 'status', flag: '--json' },
  { argv: ['status', '--json=true'], command: 'status', flag: '--json' },
  { argv: ['--help', '--json'], command: 'unknown', flag: '--json' },
  { argv: ['--version', '--json'], command: 'unknown', flag: '--json' },
  { argv: ['status', '--help', '--no-json'], command: 'status', flag: '--no-json' },
])('it refuses $argv, since JSON is the default', async (row) => {
  const ctx = await setupTest();
  const result = await ctx.run(row.argv);

  const envelope = ctx.parseEnvelope(result.stdout);

  expect({
    exitCode: result.exitCode,
    command: envelope.command,
    issues: envelope.error?.issues,
  }).toStrictEqual({
    exitCode: 2,
    command: row.command,
    issues: [{ flag: row.flag, message: 'JSON is already the default. Drop the flag.' }],
  });
});

test('it reports a valued --help and --json in one usage error', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['--help=false', '--json']);

  expect({
    exitCode: result.exitCode,
    issues: ctx.parseEnvelope(result.stdout).error?.issues,
  }).toStrictEqual({
    exitCode: 2,
    issues: [
      { flag: '--help', message: 'It takes no value. Write the flag alone.' },
      { flag: '--json', message: 'JSON is already the default. Drop the flag.' },
    ],
  });
});

test("it hands a command's own --json flag to the command", async () => {
  const ctx = await setupTest();

  const seen: unknown[] = [];

  const registry = createWringer({ name: 'shop' })
    .target('local', { mode: 'attach', access: 'read-write', host: local() })
    .command({
      path: ['order', 'send'],
      summary: 'Send an order',
      args: z.strictObject({ json: z.string() }),
      data: z.strictObject({}),
      run: (args) => {
        seen.push(args.json);

        return Promise.resolve({});
      },
    })
    .build();

  await ctx.runOn(registry, ['attach', '--target', 'local']);

  const result = await ctx.runOn(registry, ['order', 'send', '--json', '{"id":7}']);

  await ctx.runOn(registry, ['detach', '--target', 'local']);

  expect({ exitCode: result.exitCode, seen }).toStrictEqual({ exitCode: 0, seen: ['{"id":7}'] });
});

test.each(['get', 'expectData', 'human', 'noHuman', 'brief', 'noBrief'])(
  'it throws at start-up for a command with an argument named %p, which a global flag keeps',
  async (name) => {
    const ctx = await setupTest();

    const registry = createWringer({ name: 'shop' })
      .target('local', { mode: 'attach', access: 'read-write', host: local() })
      .command({
        path: ['shelf', 'sample'],
        summary: 'Sample the shelf',
        args: z.strictObject({ [name]: z.string().optional() }),
        data: z.strictObject({}),
        run: () => Promise.resolve({}),
      })
      .build();

    await expect(ctx.runOn(registry, ['status'])).rejects.toThrow(
      `The command \`shelf sample\` declares an argument \`${name}\``,
    );
  },
);

test('it throws at start-up for a command with two arguments of one flag name', async () => {
  const ctx = await setupTest();

  const registry = createWringer({ name: 'shop' })
    .target('local', { mode: 'attach', access: 'read-write', host: local() })
    .command({
      path: ['shelf', 'sample'],
      summary: 'Sample the shelf',
      args: z.strictObject({ waitMs: z.number(), 'wait-ms': z.number() }),
      data: z.strictObject({}),
      run: () => Promise.resolve({}),
    })
    .build();

  await expect(ctx.runOn(registry, ['status'])).rejects.toThrow(
    'The command `shelf sample` has arguments that make no flags: Two fields map to the flag name `wait-ms`.',
  );
});

test('it answers malformed JSON in an object flag with one usage envelope and exit code 2', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['ship', '--mode', 'post', '--address', '{']);

  const lines = result.stdout.trimEnd().split('\n');
  const envelope = ctx.parseEnvelope(result.stdout);

  expect({
    exitCode: result.exitCode,
    lines: lines.length,
    command: envelope.command,
    code: envelope.error?.code,
  }).toStrictEqual({ exitCode: 2, lines: 1, command: 'ship', code: 'usage' });
});

test.each([
  {
    argv: ['tilt', '--degrees=-15'],
    data: { degrees: -15, steps: [] },
  },
  {
    argv: ['tilt', '--degrees=-0.5', '--steps=-5', '--steps', '10', '--steps=-.25'],
    data: { degrees: -0.5, steps: [-5, 10, -0.25] },
  },
  {
    argv: ['lean', '--', '-15'],
    data: { degrees: -15 },
  },
  {
    argv: ['ship', '--mode', 'post', '--address', '{"street":"Elm Row","town":"Hollin"}'],
    data: { mode: 'post', address: { street: 'Elm Row', town: 'Hollin' } },
  },
  {
    argv: ['ship', '--mode', 'pickup', '--counter', 'east'],
    data: { mode: 'pickup', counter: 'east' },
  },
])('it passes the values in $argv to the command', async (row) => {
  const ctx = await setupTest();
  const result = await ctx.run(row.argv);

  const envelope = ctx.parseEnvelope(result.stdout);

  expect({ exitCode: result.exitCode, data: envelope.data }).toStrictEqual({
    exitCode: 0,
    data: row.data,
  });
});

test('it answers a schema refusal with the target of the run the command is on', async () => {
  const ctx = await setupTest();

  await ctx.run(['attach', '--target', 'prod']);

  const result = await ctx.run(['tilt', '--target', 'prod']);

  const envelope = ctx.parseEnvelope(result.stdout);

  expect({
    exitCode: result.exitCode,
    target: envelope.target,
    issues: envelope.error?.issues,
  }).toStrictEqual({
    exitCode: 2,
    target: 'prod',
    issues: [{ flag: '--degrees', message: 'Invalid input: expected number, received undefined' }],
  });
});

test('it prints text for a person with --human', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['use', '--feature', 'greeting', '--human']);

  expect(result.stdout).toStartWith('use passed\n{\n  "target": null,\n  "feature": "greeting",');
});

test('it prints one short line with --brief', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['use', '--feature', 'greeting', '--brief']);

  expect(result).toStrictEqual({
    exitCode: 0,
    stdout: expect.stringMatching(/^use ok=true data=\{.*"feature":"greeting".*\} evidence=0\n$/u),
    stderr: '',
  });
});

test.each(['--no-brief', '--no-human'])('it prints the JSON envelope with %s', async (flag) => {
  const ctx = await setupTest();
  const result = await ctx.run(['use', '--feature', 'greeting', flag]);

  const envelope = ctx.parseEnvelope(result.stdout);

  expect({
    exitCode: result.exitCode,
    stderr: result.stderr,
    ok: envelope.ok,
    command: envelope.command,
    data: envelope.data,
  }).toStrictEqual({
    exitCode: 0,
    stderr: '',
    ok: true,
    command: 'use',
    data: { target: null, feature: 'greeting', cursors: {} },
  });
});

test('it prints text for a person with --human and --no-brief', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['use', '--feature', 'greeting', '--human', '--no-brief']);

  expect(result).toStrictEqual({
    exitCode: 0,
    stdout: 'use passed\n{\n  "target": null,\n  "feature": "greeting",\n  "cursors": {}\n}\n',
    stderr: '',
  });
});

test('it prints the error code and message with --brief, and keeps the exit code', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['action', 'greet', '--name', 'Ines', '--brief']);

  expect(result).toStrictEqual({
    exitCode: exitCodeFor['not-running'],
    stdout:
      'action.greet ok=false error.code=not-running error.message=Target local has no running run. evidence=0\n',
    stderr: '',
  });
});

test('it leaves the doctor events out with --brief', async () => {
  const ctx = await setupTest();

  await ctx.run(['attach', '--target', 'prod']);

  const result = await ctx.run(['doctor', '--target', 'prod', '--brief']);

  expect(result).toStrictEqual({
    exitCode: 0,
    stdout: expect.stringMatching(/^doctor ok=true data=[^\n]* evidence=\d+\n$/u),
    stderr: '',
  });
});

test('it prints a doctor check outside its targets as skipped for a person with --human', async () => {
  const ctx = await setupTest();

  await ctx.run(['attach', '--target', 'prod']);

  const result = await ctx.run(['doctor', '--target', 'prod', '--human']);

  expect(result.stdout.split('\n')).toIncludeAllMembers([
    'check: {"name":"stock","status":"skipped","durationMs":0,"code":null,"message":"stock runs only on local."}',
    'doctor passed',
    '      "status": "skipped",',
  ]);
});

test('it prints the error and its hint for a person with --human', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['action', 'greet', '--name', 'Ines', '--human']);

  expect(result.stdout).toBe(
    'action.greet failed (not-running): Target local has no running run.\nhint: Run `up --target local` first.\n',
  );
});

test('it marks each command in the help as a read or a write', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['action', '--help']);

  expect(result.stdout).toContain('Greet someone [read]');
});

test("it names the length limit of done's --checked and --not-reached in the help", async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['done', '--help']);

  expect(result.stdout).toMatch(
    /--checked <checked>\s+What you did, and what you then saw, in 1,000 characters or fewer/u,
  );

  expect(result.stdout).toMatch(
    /--not-reached <not-reached>\s+What you could not check, and why, in 1,000 characters or fewer/u,
  );
});

test('it runs a command against the target --target names', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['status', '--target', 'prod']);

  const envelope = ctx.parseEnvelope(result.stdout);

  expect({ target: envelope.target, data: envelope.data }).toStrictEqual({
    target: 'prod',
    data: {
      target: 'prod',
      mode: 'attach',
      access: 'read-only',
      instance: null,
      status: 'none',
      doctor: 'none',
      feature: null,
      evidence: null,
      endpoints: {},
      services: [],
      cursors: {},
    },
  });
});

test('it runs a command for the feature --feature names', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['status', '--feature', 'greeting']);

  expect(ctx.parseEnvelope(result.stdout).feature).toBe('greeting');
});

test.each([
  ['0', '0'],
  ['2147483648, past the longest timer delay', '2147483648'],
])(
  'it answers a --timeout-ms of %s with a usage envelope and exit code 2',
  async (_label, value) => {
    const ctx = await setupTest();
    const result = await ctx.run(['status', '--timeout-ms', value]);

    const envelope = ctx.parseEnvelope(result.stdout);

    expect({ exitCode: result.exitCode, code: envelope.error?.code }).toStrictEqual({
      exitCode: 2,
      code: 'usage',
    });
  },
);

test('it answers a command that outlasts its --timeout-ms with a timeout envelope', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['wait', '--timeout-ms', '50']);

  const envelope = ctx.parseEnvelope(result.stdout);

  expect({ exitCode: result.exitCode, code: envelope.error?.code }).toStrictEqual({
    exitCode: 5,
    code: 'timeout',
  });
});

test('it hands the hidden supervisor command to the supervisor runner and prints nothing', async () => {
  const ctx = await setupTest();
  const result = await ctx.run([supervisorCommandName, 'shelf-run', 'local', ctx.root]);

  expect({ result, supervised: ctx.supervised }).toStrictEqual({
    result: { exitCode: 0, stdout: '', stderr: '' },
    supervised: [['shelf-run', 'local', ctx.root]],
  });
});

test('it answers outside a git worktree with an environment envelope and exit code 4', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['status'], '/');

  expect({
    exitCode: result.exitCode,
    code: ctx.parseEnvelope(result.stdout).error?.code,
  }).toStrictEqual({
    exitCode: 4,
    code: 'environment',
  });
});

test('it scrubs a secret that a parse failure quotes from the arguments', async () => {
  const ctx = await setupTest();

  const result = await ctx.run(
    ['planted-shop-token', '--header', 'Bearer planted-shop-token'],
    undefined,
    {
      GITHUB_TOKEN: 'planted-shop-token',
    },
  );

  expect({
    leaked: result.stdout.includes('planted-shop-token'),
    redacted: result.stdout.includes('[redacted:GITHUB_TOKEN]'),
  }).toStrictEqual({ leaked: false, redacted: true });
});

test('it prints the value at the --get path on stdout and the envelope on stderr', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['status', '--target', 'prod', '--get', 'access']);

  expect({
    exitCode: result.exitCode,
    stdout: result.stdout,
    command: ctx.parseEnvelope(result.stderr).command,
  }).toStrictEqual({ exitCode: 0, stdout: 'read-only\n', command: 'status' });
});

test('it prints an object at the --get path as its JSON', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['status', '--get', 'endpoints']);

  expect(result.stdout).toBe('{}\n');
});

test('it prints nothing on stdout and fails with check-failed when the --get path holds no value', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['status', '--get', 'rows[0].id']);

  expect({
    exitCode: result.exitCode,
    stdout: result.stdout,
    error: ctx.parseEnvelope(result.stderr).error,
  }).toStrictEqual({
    exitCode: 1,
    stdout: '',
    error: {
      code: 'check-failed',
      message: 'The data holds no value at `rows[0].id`.',
      hint: "Read the envelope's data for the paths it holds.",
    },
  });
});

test('it prints nothing on stdout under --get when the command fails', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['wait', '--timeout-ms', '50', '--get', 'done']);

  expect({
    exitCode: result.exitCode,
    stdout: result.stdout,
    code: ctx.parseEnvelope(result.stderr).error?.code,
  }).toStrictEqual({ exitCode: 5, stdout: '', code: 'timeout' });
});

test.each([
  { flag: '--get', argv: ['status', '--get', 'rows[x]'] },
  { flag: '--expect-data', argv: ['status', '--expect-data', '{'] },
])('it gives the unreadable value of $flag an issue and no hint', async (row) => {
  const ctx = await setupTest();
  const result = await ctx.run(row.argv);

  const written = result.stderr === '' ? result.stdout : result.stderr;
  const error = ctx.parseEnvelope(written).error;

  expect({ flags: error?.issues?.map((issue) => issue.flag), hint: error?.hint }).toStrictEqual({
    flags: [row.flag],
    hint: null,
  });
});

test('it answers a --get path that fails to parse with a usage envelope on stderr', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['status', '--get', 'rows[x]']);

  expect({
    exitCode: result.exitCode,
    stdout: result.stdout,
    code: ctx.parseEnvelope(result.stderr).error?.code,
  }).toStrictEqual({ exitCode: 2, stdout: '', code: 'usage' });
});

test('it passes a command whose data matches --expect-data', async () => {
  const ctx = await setupTest();

  const result = await ctx.run([
    'status',
    '--target',
    'prod',
    '--expect-data',
    '{"access":"read-only","services":[]}',
  ]);

  expect({ exitCode: result.exitCode, ok: ctx.parseEnvelope(result.stdout).ok }).toStrictEqual({
    exitCode: 0,
    ok: true,
  });
});

test('it fails a command whose data differs from --expect-data with check-failed', async () => {
  const ctx = await setupTest();

  const result = await ctx.run([
    'status',
    '--target',
    'prod',
    '--expect-data',
    '{"doctor":"passed"}',
  ]);

  expect({
    exitCode: result.exitCode,
    message: ctx.parseEnvelope(result.stdout).error?.message,
  }).toStrictEqual({
    exitCode: 1,
    message: 'The data does not match --expect-data: doctor: expected "passed", got "none".',
  });
});

test('it answers --expect-data that is not JSON with a usage envelope and exit code 2', async () => {
  const ctx = await setupTest();
  const result = await ctx.run(['status', '--expect-data', '{doctor: 1}']);

  expect({
    exitCode: result.exitCode,
    code: ctx.parseEnvelope(result.stdout).error?.code,
  }).toStrictEqual({ exitCode: 2, code: 'usage' });
});

test.each([
  { flag: '--get', value: 'synthetic-run-only-secret' },
  { flag: '--expect-data', value: 'syntheticrunonlysecret' },
])('it never quotes a $flag value that fails to parse', async (row) => {
  const ctx = await setupTest();
  const result = await ctx.run(['status', row.flag, row.value]);

  expect({
    exitCode: result.exitCode,
    quoted: `${result.stdout}${result.stderr}`.includes(row.value),
  }).toStrictEqual({ exitCode: 2, quoted: false });
});

test('it prints a report over the data cap whole with --human when no payload file can be written', async () => {
  const ctx = await setupTest();

  const desks = createWringer({ name: 'desks' })
    .target('prod', {
      mode: 'attach',
      access: 'read-only',
      host: local(),
      endpoints: () => ({ web: 'https://demo.example' }),
    })
    .feature(
      ...Array.from({ length: 16 }, (_, desk) => ({
        name: `desk-${String(desk)}`,
        summary: `Greet a visitor at desk ${String(desk)}`,
        area: 'Front desk',
      })),
    )
    .build();

  await ctx.runOn(desks, ['attach', '--target', 'prod']);

  for (const feature of desks.features) {
    await ctx.runOn(desks, [
      'done',
      '--target',
      'prod',
      '--feature',
      feature.name,
      '--checked',
      'The desk greeted Ines. '.repeat(40),
      '--not-reached',
      'The desk was shut on Sunday. '.repeat(30),
    ]);
  }

  await ctx.runOn(desks, ['detach', '--target', 'prod']);
  await ctx.blockPayloadFolder();

  const result = await ctx.runOn(desks, ['report', '--human']);

  expect(result).toStrictEqual({
    exitCode: 0,
    stdout: expect.stringMatching(
      /^<!-- wringer:report -->[\s\S]{32768,}<code>desk-15<\/code>[\s\S]*<!-- \/wringer:report -->\n$/u,
    ),
    stderr: '',
  });
});
