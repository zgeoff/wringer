import { expect, test } from 'bun:test';
import type { GunshiFlags } from '@zgeoff/gunshi-schema';
import { getUndeclaredJSONFlags } from './get-undeclared-json-flags.ts';

function setupTest() {
  const base = { fromFile: false, positional: false, repeated: false, required: true };
  const json = { ...base, field: 'json', flag: 'json' };

  return {
    flags: new Map<string, GunshiFlags>([
      ['order send', { args: {}, fields: [{ ...json, type: 'string' }] }],
      ['order read', { args: {}, fields: [{ ...json, type: 'string', positional: true }] }],
      ['order mark', { args: {}, fields: [{ ...json, type: 'boolean' }] }],
      [
        'order remove',
        { args: {}, fields: [{ ...base, field: 'noJson', flag: 'no-json', type: 'string' }] },
      ],
      ['status', { args: {}, fields: [] }],
    ]),
  };
}

test.each([
  { name: 'no flag', argv: ['status'], found: [] },
  { name: '--json on a command without one', argv: ['status', '--json'], found: ['--json'] },
  { name: '--json=true', argv: ['status', '--json=true'], found: ['--json'] },
  { name: 'a value with a newline', argv: ['--version', '--json=a\nb'], found: ['--json'] },
  { name: '--no-json', argv: ['status', '--no-json'], found: ['--no-json'] },
  { name: '--json at the root', argv: ['--help', '--json'], found: ['--json'] },
  { name: '--json on a group word', argv: ['order', '--json'], found: ['--json'] },
  { name: "a command's own --json", argv: ['order', 'send', '--json', '{}'], found: [] },
  {
    name: "a command's own --json after a format flag",
    argv: ['order', '--human', 'send', '--json={}'],
    found: [],
  },
  {
    name: '--json beside a positional json',
    argv: ['order', 'read', 'x', '--json'],
    found: ['--json'],
  },
  {
    name: '--no-json beside a string json',
    argv: ['order', 'send', '--no-json'],
    found: ['--no-json'],
  },
  { name: "a boolean json's --no-json", argv: ['order', 'mark', '--no-json'], found: [] },
  { name: "a command's own --no-json", argv: ['order', 'remove', '--no-json=x'], found: [] },
  {
    name: 'both spellings',
    argv: ['status', '--json', '--no-json'],
    found: ['--json', '--no-json'],
  },
  {
    name: "a command's own --json after a global flag's value",
    argv: ['order', '--target', 'local', 'send', '--json={}'],
    found: [],
  },
  {
    name: '--json where a global value names a command word',
    argv: ['order', '--target', 'send', '--help', '--json'],
    found: ['--json'],
  },
  { name: '--json after `--`', argv: ['status', '--', '--json'], found: [] },
])('it finds $name', (row) => {
  const ctx = setupTest();

  expect(getUndeclaredJSONFlags(row.argv, ctx.flags)).toStrictEqual(row.found);
});
