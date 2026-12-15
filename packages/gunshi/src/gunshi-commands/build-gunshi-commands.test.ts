import { expect, mock, test } from 'bun:test';
import { createDemoWringer } from '../test-utils/create-demo-wringer.ts';
import { buildCommandFlags } from './build-command-flags.ts';
import { buildGunshiCommands } from './build-gunshi-commands.ts';
import type { InvokeResult } from './build-gunshi-commands.ts';

function setupTest() {
  const wringer = createDemoWringer();

  return {
    buildCommands: () =>
      buildGunshiCommands(
        wringer,
        buildCommandFlags(wringer),
        mock<(result: InvokeResult) => void>(),
      ),
  };
}

test('it nests each command under the words of its path', () => {
  const ctx = setupTest();
  const commands = ctx.buildCommands();

  expect(commands['action']?.subCommands).toStrictEqual({
    greet: expect.objectContaining({ name: 'greet', description: 'Greet someone [read]' }),
  });
});

// The top-level help lists only the first word of each path, so a group names its commands there,
// however deep, and a command that is also a group names the commands under it after its summary.
test('it describes a group by every command under it', () => {
  const ctx = setupTest();
  const commands = ctx.buildCommands();

  expect({
    action: commands['action']?.description,
    warehouse: commands['warehouse']?.description,
    bin: commands['bin']?.description,
  }).toStrictEqual({
    action: 'Commands: greet',
    warehouse: 'Commands: shelf inspect',
    bin: 'Show a bin [read]. Commands: empty',
  });
});

test('it marks a command with no declared effect as a write', () => {
  const ctx = setupTest();
  const commands = ctx.buildCommands();

  expect(commands['exec']?.description).toEndWith('[write]');
});

test('it marks a command that decides its effect by its arguments as a read or a write', () => {
  const ctx = setupTest();
  const commands = ctx.buildCommands();

  expect(commands['ship']?.description).toBe('Ship an order by post or for pickup [read or write]');
});

test('it gives every command the global flags and a hidden home for extra words', () => {
  const ctx = setupTest();
  const commands = ctx.buildCommands();

  expect(Object.keys(commands['status']?.args ?? {})).toStrictEqual([
    'target',
    'feature',
    'timeoutMs',
    'get',
    'expectData',
    'human',
    'json',
    'brief',
    'gunshi-schema-extra-words',
  ]);
});

test('it declares a command’s positionals to gunshi in order', () => {
  const ctx = setupTest();
  const commands = ctx.buildCommands();

  const declared = Object.entries(commands['label']?.args ?? {}).map(([name, schema]) => [
    name,
    schema.type,
  ]);

  expect(declared).toStrictEqual([
    ['target', 'string'],
    ['feature', 'string'],
    ['timeoutMs', 'number'],
    ['get', 'string'],
    ['expectData', 'string'],
    ['human', 'boolean'],
    ['json', 'boolean'],
    ['brief', 'boolean'],
    ['label', 'string'],
    ['finish', 'enum'],
    ['shelf', 'positional'],
    ['item', 'positional'],
    ['gunshi-schema-extra-words', 'positional'],
  ]);
});
