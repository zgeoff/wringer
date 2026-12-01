import { expect, expectTypeOf, test } from 'bun:test';
import { z } from 'zod';
import { local } from '../host/local.ts';
import { notes } from '../test-utils/notes.ts';
import { WringerError } from '../wringer-error.ts';
import { bindDrivers } from './bind-drivers.ts';
import { createWringer } from './create-wringer.ts';
import { defineDriver } from './define-driver.ts';

function setupTest() {
  const shelf = z.strictObject({ kind: z.literal('shelf'), shelf: z.string() });
  const get = z.strictObject({ kind: z.literal('get'), get: z.string() });
  const expectData = z.strictObject({ kind: z.literal('check'), expectData: z.string() });
  const namedBranch = expectData.meta({ id: 'ReservedNamedBranch' });
  const namedDiscriminated = z.discriminatedUnion('kind', [shelf, get]);
  const defaulted = z.strictObject({ get: z.string().default('rows') });

  const reservedArgShapes: Readonly<Record<string, z.ZodType>> = {
    'a named union': z.union([shelf, get]).meta({ id: 'ReservedNamedUnion' }),
    'a union with a named branch': z.union([shelf, namedBranch]),
    'a described union': z.union([shelf, get]).describe('What to sample'),
    'a discriminated union': z.discriminatedUnion('kind', [shelf, expectData]),
    'a named discriminated union': namedDiscriminated.meta({ id: 'ReservedNamedDiscriminated' }),
    'an intersection': z.intersection(z.object({ shelf: z.string() }), get),
    'an optional object': z.strictObject({ expectData: z.string() }).optional(),
    'a union with a defaulted field': z.union([shelf, defaulted]),
  };

  return {
    reservedArgShapes,
    createSampleWringer: (args: z.ZodType | undefined) =>
      createWringer({ name: 'shop' })
        .target('local', { mode: 'attach', access: 'read-write', host: local() })
        .command({
          path: ['sample'],
          summary: 'Sample the shelf',
          args: args ?? z.strictObject({}),
          data: z.strictObject({}),
          run: () => Promise.resolve({}),
        })
        .build(),
  };
}

test('it registers the built-ins, the driver commands and each action under `action`', () => {
  const wringer = createWringer({ name: 'shop' })
    .use(notes({}))
    .target('local', { mode: 'attach', access: 'read-write', host: local() })
    .action({
      name: 'seed',
      summary: 'Seed',
      effect: 'write',
      input: z.strictObject({}),
      data: z.strictObject({}),
      run: () => Promise.resolve({}),
    })
    .build();

  expect([...wringer.commands.keys()]).toStrictEqual([
    'up',
    'attach',
    'down',
    'detach',
    'status',
    'use',
    'features',
    'done',
    'report',
    'gate',
    'publish',
    'doctor',
    'exec',
    'judge',
    'notes add',
    'notes list',
    'action seed',
  ]);
});

test('it refuses a repo command whose path a built-in already holds', () => {
  const builder = createWringer({ name: 'shop' })
    .target('local', { mode: 'attach', access: 'read-write', host: local() })
    .command({
      path: ['status'],
      summary: 'Another status',
      args: z.strictObject({}),
      data: z.strictObject({}),
      run: () => Promise.resolve({}),
    });

  expect(() => builder.build()).toThrow('Two commands share the name `status`.');
});

test.each(['get', 'expectData'])(
  'it refuses a repo command with an argument named %p, which a global flag keeps',
  (name) => {
    const builder = createWringer({ name: 'shop' })
      .target('local', { mode: 'attach', access: 'read-write', host: local() })
      .command({
        path: ['sample'],
        summary: 'Sample the shelf',
        args: z.strictObject({ [name]: z.string().optional() }),
        data: z.strictObject({}),
        run: () => Promise.resolve({}),
      });

    expect(() => builder.build()).toThrow(
      `The command \`sample\` declares an argument \`${name}\`, which the global check flag keeps.`,
    );
  },
);

test('it refuses an action with a union branch that holds an argument named get', () => {
  const shelfInput = z.strictObject({ shelf: z.string() });
  const getInput = z.strictObject({ get: z.string() });

  const builder = createWringer({ name: 'shop' })
    .target('local', { mode: 'attach', access: 'read-write', host: local() })
    .action({
      name: 'sample',
      summary: 'Sample the shelf',
      effect: 'read',
      input: z.union([shelfInput, getInput]),
      data: z.strictObject({}),
      run: () => Promise.resolve({}),
    });

  expect(() => builder.build()).toThrow('declares an argument `get`');
});

test.each([
  ['a named union', 'get'],
  ['a union with a named branch', 'expectData'],
  ['a described union', 'get'],
  ['a discriminated union', 'expectData'],
  ['a named discriminated union', 'get'],
  ['an intersection', 'get'],
  ['an optional object', 'expectData'],
  ['a union with a defaulted field', 'get'],
] as const)('it refuses a repo command whose args are %s with a reserved name', (shape, name) => {
  const ctx = setupTest();

  expect(() => ctx.createSampleWringer(ctx.reservedArgShapes[shape])).toThrow(
    `declares an argument \`${name}\``,
  );
});

test('it refuses a driver command that declares it needs no run', () => {
  const shelf = defineDriver({
    name: 'shelf',
    options: z.strictObject({}),
    targetConfig: z.strictObject({}),
    services: {},
    client: () => ({}),
    commands: (command) => [
      command({
        path: ['shelf', 'count'],
        summary: 'Count the shelf',
        args: z.strictObject({}),
        data: z.strictObject({}),
        effect: 'read',
        needsRun: false,
        run: () => Promise.resolve({}),
      }),
    ],
  });

  const builder = createWringer({ name: 'shop' })
    .use(shelf({}))
    .target('local', { mode: 'attach', access: 'read-write', host: local() });

  expect(() => builder.build()).toThrow(
    "The driver command `shelf count` needs a run, because its client calls the run's services.",
  );
});

test('it refuses two drivers of one name', () => {
  const builder = createWringer({ name: 'shop' })
    .use(notes({ prefix: 'a' }))
    .use(notes({ prefix: 'b' }))
    .target('local', { mode: 'attach', access: 'read-write', host: local() });

  expect(() => builder.build()).toThrow('Two drivers are named `notes`.');
});

test('it refuses a repo check named revision when an attach target declares revision', () => {
  const builder = createWringer({ name: 'shop' })
    .target('staging', {
      mode: 'attach',
      access: 'read-only',
      host: local(),
      revision: () => '5e1d0a7',
    })
    .check({
      name: 'revision',
      timeoutMs: 1000,
      input: z.strictObject({}),
      data: z.strictObject({}),
      run: () => Promise.resolve({}),
    });

  expect(() => builder.build()).toThrow(
    expect.objectContaining({ code: 'usage', message: expect.stringContaining('`revision`') }),
  );
});

test('it accepts a repo check named revision when no target declares revision', () => {
  const builder = createWringer({ name: 'shop' })
    .target('staging', { mode: 'attach', access: 'read-only', host: local() })
    .check({
      name: 'revision',
      timeoutMs: 1000,
      input: z.strictObject({}),
      data: z.strictObject({}),
      run: () => Promise.resolve({}),
    });

  expect(builder.build().checks.map((check) => check.name)).toStrictEqual(['revision']);
});

test('it refuses a CLI with no target', () => {
  expect(() => createWringer({ name: 'shop' }).build()).toThrow(
    'A wringer CLI needs at least one target.',
  );
});

test('it keeps the state folder in .wringer unless the repo names another', () => {
  const wringer = createWringer({ name: 'shop' })
    .target('local', { mode: 'attach', access: 'read-write', host: local() })
    .build();

  expect(wringer.stateDir).toBe('.wringer');
});

test('it collects the ignore globs of each `ignore` call in order', () => {
  const wringer = createWringer({ name: 'shop' })
    .target('local', { mode: 'attach', access: 'read-write', host: local() })
    .ignore('docs/**', '**/*.md')
    .ignore('.github/**')
    .build();

  expect(wringer.ignore).toStrictEqual(['docs/**', '**/*.md', '.github/**']);
});

test('it ignores no path unless the repo lists some', () => {
  const wringer = createWringer({ name: 'shop' })
    .target('local', { mode: 'attach', access: 'read-write', host: local() })
    .build();

  expect(wringer.ignore).toStrictEqual([]);
});

test('it types an action against the drivers the repo bound', () => {
  const shop = bindDrivers([notes({})] as const);

  const action = shop.defineAction({
    name: 'count',
    summary: 'Count',
    effect: 'read',
    input: z.strictObject({}),
    data: z.strictObject({ count: z.number() }),
    run: async (_input, ctx) => {
      expectTypeOf(ctx.drivers).not.toHaveProperty('payments');

      const listed = await ctx.drivers.notes.list(null);

      return { count: listed.length };
    },
  });

  expect(action.name).toBe('count');
});

test('it refuses a launch target that carries attach-only endpoints, at compile time', () => {
  const shop = bindDrivers([notes({})] as const);

  // @ts-expect-error -- a launch target takes no endpoints
  const target = shop.defineTarget({
    mode: 'launch',
    access: 'read-write',
    host: local(),
    launch: () => ({ command: ['true'], ready: () => ({}) }),
    endpoints: () => ({}),
  });

  expect(target.mode).toBe('launch');
});

test('it collects the shared globs of each `shared` call in order, and no other path', () => {
  const wringer = createWringer({ name: 'shop' })
    .target('local', { mode: 'attach', access: 'read-write', host: local() })
    .shared('package.json', 'bun.lock')
    .shared('verify/**')
    .build();

  expect(wringer.shared).toStrictEqual(['package.json', 'bun.lock', 'verify/**']);
});

test('it shares no path unless the repo lists some', () => {
  const wringer = createWringer({ name: 'shop' })
    .target('local', { mode: 'attach', access: 'read-write', host: local() })
    .build();

  expect(wringer.shared).toStrictEqual([]);
});

test('it refuses a feature name of 65 characters', () => {
  const builder = createWringer({ name: 'shop' })
    .target('local', { mode: 'attach', access: 'read-write', host: local() })
    .feature({ name: 'a'.repeat(65), summary: 'Pay', paths: ['src/**'] });

  expect(() => builder.build()).toThrowWithMessage(
    WringerError,
    /The feature name `a{65}` is longer than 64 characters/u,
  );
});

test('it refuses a target name of 65 characters', () => {
  const builder = createWringer({ name: 'shop' }).target('t'.repeat(65), {
    mode: 'attach',
    access: 'read-write',
    host: local(),
  });

  expect(() => builder.build()).toThrowWithMessage(
    WringerError,
    /The target name `t{65}` is longer than 64 characters/u,
  );
});

test.each([
  ['65 characters', 'r'.repeat(65)],
  ['no characters', ''],
])('it refuses a registry name of %s', (_label, name) => {
  const builder = createWringer({ name }).target('local', {
    mode: 'attach',
    access: 'read-write',
    host: local(),
  });

  expect(() => builder.build()).toThrowWithMessage(
    WringerError,
    /The registry name `r*` must hold 1 to 64 characters/u,
  );
});

test('it accepts a feature name of 64 characters', () => {
  const wringer = createWringer({ name: 'shop' })
    .target('local', { mode: 'attach', access: 'read-write', host: local() })
    .feature({ name: 'a'.repeat(64), summary: 'Pay', paths: ['src/**'] })
    .build();

  expect(wringer.features.map((feature) => feature.name)).toStrictEqual(['a'.repeat(64)]);
});

test.each([
  {
    place: 'ignore',
    glob: '!docs/**',
    createRegistry: () =>
      createWringer({ name: 'shop' })
        .target('local', { mode: 'attach', access: 'read-write', host: local() })
        .ignore('!docs/**')
        .build(),
  },
  {
    place: 'shared',
    glob: '!verify/**',
    createRegistry: () =>
      createWringer({ name: 'shop' })
        .target('local', { mode: 'attach', access: 'read-write', host: local() })
        .shared('!verify/**')
        .build(),
  },
  {
    place: 'feature `pay` paths',
    glob: '!src/legacy/**',
    createRegistry: () =>
      createWringer({ name: 'shop' })
        .target('local', { mode: 'attach', access: 'read-write', host: local() })
        .feature({ name: 'pay', summary: 'Pay', paths: ['!src/legacy/**'] })
        .build(),
  },
  {
    place: 'feature `pay` entries',
    glob: '!src/legacy/**',
    createRegistry: () =>
      createWringer({ name: 'shop' })
        .target('local', { mode: 'attach', access: 'read-write', host: local() })
        .feature({ name: 'pay', summary: 'Pay', entries: ['!src/legacy/**'] })
        .build(),
  },
  {
    place: 'feature `pay` extra',
    glob: '!journeys/**',
    createRegistry: () =>
      createWringer({ name: 'shop' })
        .target('local', { mode: 'attach', access: 'read-write', host: local() })
        .feature({ name: 'pay', summary: 'Pay', entries: ['src/pay.ts'], extra: ['!journeys/**'] })
        .build(),
  },
])('it refuses a negated glob in $place', (row) => {
  expect(row.createRegistry).toThrowWithMessage(
    WringerError,
    `The ${row.place} glob \`${row.glob}\` starts with \`!\`, which matches every path outside it.`,
  );
});

test('it accepts a glob with a `!` that is not its first character', () => {
  const wringer = createWringer({ name: 'shop' })
    .target('local', { mode: 'attach', access: 'read-write', host: local() })
    .ignore('docs/a!b/**')
    .shared('verify/**')
    .feature({ name: 'pay', summary: 'Pay', paths: ['src/**'] })
    .build();

  expect(wringer.ignore).toStrictEqual(['docs/a!b/**']);
});

test('it refuses a feature with no entries and no paths', () => {
  const builder = createWringer({ name: 'shop' })
    .target('local', { mode: 'attach', access: 'read-write', host: local() })
    .feature({ name: 'pay', summary: 'Pay', extra: ['journeys/**'] });

  expect(() => builder.build()).toThrowWithMessage(
    WringerError,
    'The feature `pay` has no `entries` and no `paths`, so it owns no file.',
  );
});

test('it registers a feature with entries and extra, and empty lists for what it leaves out', () => {
  const wringer = createWringer({ name: 'shop' })
    .target('local', { mode: 'attach', access: 'read-write', host: local() })
    .feature({ name: 'pay', summary: 'Pay', entries: ['src/pay.ts'], extra: ['journeys/**'] })
    .build();

  expect(wringer.features).toStrictEqual([
    { name: 'pay', summary: 'Pay', entries: ['src/pay.ts'], extra: ['journeys/**'], paths: [] },
  ]);
});

test.each([
  ['0', 0],
  ['1.5', 1.5],
  ['2 147 483 648', 2_147_483_648],
])('it refuses a launch target whose readyTimeoutMs is %s', (_label, readyTimeoutMs) => {
  const builder = createWringer({ name: 'shop' }).target('local', {
    mode: 'launch',
    access: 'read-write',
    host: local(),
    readyTimeoutMs,
    launch: () => ({ command: ['true'], ready: () => null }),
  });

  expect(() => builder.build()).toThrowWithMessage(
    WringerError,
    /The target `local` sets a `readyTimeoutMs` outside 1 to 2147483647 whole ms/u,
  );
});
