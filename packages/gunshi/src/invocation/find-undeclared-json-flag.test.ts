import { expect, test } from 'bun:test';
import type { GunshiFlags } from '@zgeoff/gunshi-schema';
import { findUndeclaredJSONFlag } from './find-undeclared-json-flag.ts';

function setupTest() {
  const withJSON: GunshiFlags = {
    args: { json: { type: 'string' } },
    fields: [
      {
        field: 'json',
        flag: 'json',
        fromFile: false,
        positional: false,
        repeated: false,
        required: true,
        type: 'string',
      },
    ],
  };

  const plain: GunshiFlags = { args: {}, fields: [] };

  return {
    flags: new Map([
      ['order send', withJSON],
      ['status', plain],
    ]),
  };
}

test.each([
  { name: 'no flag', argv: ['status'], found: null },
  { name: '--json on a command without one', argv: ['status', '--json'], found: '--json' },
  { name: '--json=true', argv: ['status', '--json=true'], found: '--json' },
  { name: '--no-json', argv: ['status', '--no-json'], found: '--no-json' },
  { name: '--json at the root', argv: ['--help', '--json'], found: '--json' },
  { name: '--json on a group word', argv: ['order', '--json'], found: '--json' },
  { name: "a command's own --json", argv: ['order', 'send', '--json', '{}'], found: null },
  { name: '--json after `--`', argv: ['status', '--', '--json'], found: null },
])('it finds $name', (row) => {
  const ctx = setupTest();

  expect(findUndeclaredJSONFlag(row.argv, ctx.flags)).toBe(row.found);
});
