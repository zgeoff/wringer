import { expect, test } from 'bun:test';
import { WringerError, createWringer, local } from '@wringer/core';
import { z } from 'zod';
import { buildCommandFlags } from './build-command-flags.ts';

function setupTest() {
  return {
    buildSampleFlags: (args: z.ZodType, positionals: readonly string[] = []) =>
      buildCommandFlags(
        createWringer({ name: 'shop' })
          .target('local', { mode: 'attach', access: 'read-write', host: local() })
          .command({
            path: ['shelf', 'sample'],
            summary: 'Sample the shelf',
            args,
            positionals,
            data: z.strictObject({}),
            run: () => Promise.resolve({}),
          })
          .build(),
      ),
  };
}

test('it gives each command of the registry its fields, by the words of its path', () => {
  const ctx = setupTest();

  const flags = ctx.buildSampleFlags(
    z.strictObject({ shelf: z.string(), waitMs: z.number().optional() }),
    ['shelf'],
  );

  expect(
    flags.get('shelf sample')?.fields.map((field) => [field.field, field.flag, field.positional]),
  ).toStrictEqual([
    ['shelf', 'shelf', true],
    ['waitMs', 'wait-ms', false],
  ]);
});

test.each([
  { name: 'get', flag: 'get' },
  { name: 'expectData', flag: 'expect-data' },
  { name: 'expect-data', flag: 'expect-data' },
  { name: 'human', flag: 'human' },
  { name: 'noHuman', flag: 'no-human' },
  { name: 'brief', flag: 'brief' },
  { name: 'noBrief', flag: 'no-brief' },
])('it refuses a command with an argument named $name, which a global flag keeps', (row) => {
  const ctx = setupTest();

  expect(() => ctx.buildSampleFlags(z.strictObject({ [row.name]: z.string().optional() }))).toThrow(
    new WringerError('usage', {
      message: `The command \`shelf sample\` declares an argument \`${row.name}\`, and every command takes the global flag \`--${row.flag}\`.`,
    }),
  );
});

test.each(['target', 'feature', 'timeoutMs', 'json'])(
  'it takes a command with an argument named %p, which replaces the global flag',
  (name) => {
    const ctx = setupTest();
    const flags = ctx.buildSampleFlags(z.strictObject({ [name]: z.string().optional() }));

    expect(flags.get('shelf sample')?.fields.map((field) => field.field)).toStrictEqual([name]);
  },
);

test('it refuses a union with a named branch that holds a reserved name', () => {
  const ctx = setupTest();
  const shelf = z.strictObject({ kind: z.literal('shelf'), shelf: z.string() });
  const check = z.strictObject({ kind: z.literal('check'), expectData: z.string() });

  expect(() =>
    ctx.buildSampleFlags(z.union([shelf, check.meta({ id: 'ReservedNamedBranch' })])),
  ).toThrow('declares an argument `expectData`');
});

test('it refuses a named union that holds a reserved name', () => {
  const ctx = setupTest();
  const shelf = z.strictObject({ kind: z.literal('shelf'), shelf: z.string() });
  const get = z.strictObject({ kind: z.literal('get'), get: z.string() });

  expect(() =>
    ctx.buildSampleFlags(z.union([shelf, get]).meta({ id: 'ReservedNamedUnion' })),
  ).toThrow('declares an argument `get`');
});

test('it refuses a described union that holds a reserved name', () => {
  const ctx = setupTest();
  const shelf = z.strictObject({ kind: z.literal('shelf'), shelf: z.string() });
  const get = z.strictObject({ kind: z.literal('get'), get: z.string() });

  expect(() => ctx.buildSampleFlags(z.union([shelf, get]).describe('What to sample'))).toThrow(
    'declares an argument `get`',
  );
});

test('it refuses a discriminated union that holds a reserved name', () => {
  const ctx = setupTest();
  const shelf = z.strictObject({ kind: z.literal('shelf'), shelf: z.string() });
  const check = z.strictObject({ kind: z.literal('check'), expectData: z.string() });

  expect(() => ctx.buildSampleFlags(z.discriminatedUnion('kind', [shelf, check]))).toThrow(
    'declares an argument `expectData`',
  );
});

test('it refuses a named discriminated union that holds a reserved name', () => {
  const ctx = setupTest();
  const shelf = z.strictObject({ kind: z.literal('shelf'), shelf: z.string() });
  const get = z.strictObject({ kind: z.literal('get'), get: z.string() });

  expect(() =>
    ctx.buildSampleFlags(
      z.discriminatedUnion('kind', [shelf, get]).meta({ id: 'ReservedNamedDiscriminated' }),
    ),
  ).toThrow('declares an argument `get`');
});

test('it refuses an intersection that holds a reserved name', () => {
  const ctx = setupTest();
  const args = z.intersection(z.object({ shelf: z.string() }), z.strictObject({ get: z.string() }));

  expect(() => ctx.buildSampleFlags(args)).toThrow('declares an argument `get`');
});

test('it refuses an optional object that holds a reserved name', () => {
  const ctx = setupTest();

  expect(() => ctx.buildSampleFlags(z.strictObject({ expectData: z.string() }).optional())).toThrow(
    'declares an argument `expectData`',
  );
});

test('it refuses a union with a defaulted field of a reserved name', () => {
  const ctx = setupTest();
  const shelf = z.strictObject({ kind: z.literal('shelf'), shelf: z.string() });
  const defaulted = z.strictObject({ get: z.string().default('rows') });

  expect(() => ctx.buildSampleFlags(z.union([shelf, defaulted]))).toThrow(
    'declares an argument `get`',
  );
});

test('it refuses an action whose input holds a reserved name', () => {
  const shelfInput = z.strictObject({ shelf: z.string() });
  const getInput = z.strictObject({ get: z.string() });

  const wringer = createWringer({ name: 'shop' })
    .target('local', { mode: 'attach', access: 'read-write', host: local() })
    .action({
      name: 'sample',
      summary: 'Sample the shelf',
      effect: 'read',
      input: z.union([shelfInput, getInput]),
      data: z.strictObject({}),
      run: () => Promise.resolve({}),
    })
    .build();

  expect(() => buildCommandFlags(wringer)).toThrow(
    'The command `action sample` declares an argument `get`',
  );
});

test('it refuses two arguments that share a flag name, and names the command', () => {
  const ctx = setupTest();

  expect(() =>
    ctx.buildSampleFlags(z.strictObject({ waitMs: z.number(), 'wait-ms': z.number() })),
  ).toThrow(
    new WringerError('usage', {
      message:
        'The command `shelf sample` has arguments that make no flags: Two fields map to the flag name `wait-ms`.',
    }),
  );
});

test('it refuses a positional the arguments lack, and names the command', () => {
  const ctx = setupTest();

  expect(() => ctx.buildSampleFlags(z.strictObject({ shelf: z.string() }), ['bin'])).toThrow(
    'The command `shelf sample` has arguments that make no flags: The input schema has no field `bin`.',
  );
});

test('it refuses a list positional before another, and names the command', () => {
  const ctx = setupTest();
  const args = z.strictObject({ shelves: z.array(z.string()), bin: z.string() });

  expect(() => ctx.buildSampleFlags(args, ['shelves', 'bin'])).toThrow(
    'The command `shelf sample` has arguments that make no flags: The positional `shelves` takes a list, so it must come last.',
  );
});

test('it names the command when the JSON Schema of its arguments fails to convert', () => {
  const ctx = setupTest();
  const cycle: Record<string, unknown> = {};

  cycle['self'] = cycle;

  const options = z.record(z.string(), z.unknown()).default(() => cycle);

  expect(() => ctx.buildSampleFlags(z.strictObject({ options }))).toThrow(
    'The command `shelf sample` has arguments that make no flags:',
  );
});

test('it builds the flags of one registry once', () => {
  const calls: string[] = [];

  const wringer = createWringer({ name: 'shop' })
    .target('local', { mode: 'attach', access: 'read-write', host: local() })
    .command({
      path: ['shelf', 'sample'],
      summary: 'Sample the shelf',
      args: z.strictObject({
        label: z.string().default(() => {
          calls.push('built');

          return 'sample';
        }),
      }),
      data: z.strictObject({}),
      run: () => Promise.resolve({}),
    })
    .build();

  buildCommandFlags(wringer);
  buildCommandFlags(wringer);

  expect(calls).toStrictEqual(['built']);
});
