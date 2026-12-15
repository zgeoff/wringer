import { expect, test } from 'bun:test';
import { z } from 'zod';
import { prepareArgs } from './prepare-args.ts';

test('it hands the parsed arguments to the builder', () => {
  const result = prepareArgs(
    z.strictObject({ shelf: z.string(), rows: z.number().default(2) }),
    { shelf: 'top' },
    (args) => `${args.shelf}:${args.rows}`,
  );

  expect(result).toStrictEqual({ ok: true, prepared: 'top:2' });
});

test('it reads missing arguments as an empty object', () => {
  const result = prepareArgs(z.strictObject({}), undefined, () => 'built');

  expect(result).toStrictEqual({ ok: true, prepared: 'built' });
});

test('it answers arguments the schema refuses with one issue per problem and its path', () => {
  const row = z.strictObject({ bin: z.number() });

  const result = prepareArgs(
    z.strictObject({ shelf: z.string(), rows: z.array(row) }),
    { rows: [{ bin: 'left' }] },
    () => 'built',
  );

  expect(result).toStrictEqual({
    ok: false,
    message:
      'The arguments are not valid: shelf: Invalid input: expected string, received undefined; rows.0.bin: Invalid input: expected number, received string',
    issues: [
      { path: ['shelf'], message: 'Invalid input: expected string, received undefined' },
      { path: ['rows', 0, 'bin'], message: 'Invalid input: expected number, received string' },
    ],
  });
});

test('it gives a problem of the whole arguments no path', () => {
  const result = prepareArgs(z.strictObject({}), 'top', () => 'built');

  expect(result).toStrictEqual({
    ok: false,
    message: 'The arguments are not valid: Invalid input: expected object, received string',
    issues: [{ message: 'Invalid input: expected object, received string' }],
  });
});
