import { expect, test } from 'bun:test';
import { createDemoWringer } from '../test-utils/create-demo-wringer.ts';
import { buildCallArgv } from './build-call-argv.ts';

test.each([
  ['a number flag with 1', ['tilt', '--degrees', '$DEG'], ['tilt', '--degrees', '1']],
  ['a number positional with 1', ['lean', '$DEG'], ['lean', '1']],
  [
    'an enum flag with its first choice',
    ['label', 'top', 'jar', '--finish', '$F'],
    ['label', 'top', 'jar', '--finish', ''],
  ],
  ['a text positional with its own text', ['move', '$ITEM', 'top'], ['move', '$ITEM', 'top']],
  [
    '--expect-data with JSON null',
    ['label', 'a', 'b', '--expect-data', '$WANT'],
    ['label', 'a', 'b', '--expect-data', 'null'],
  ],
  [
    '--timeout-ms with 1',
    ['lean', '2', '--timeout-ms', '$WAIT'],
    ['lean', '2', '--timeout-ms', '1'],
  ],
  [
    'the value after a boolean flag as a positional',
    ['action', 'greet', '--loud', '$NAME'],
    ['action', 'greet', '--loud', '$NAME'],
  ],
])('it fills %s', (_case, texts, argv) => {
  const words = texts.map((text) =>
    text.startsWith('$') ? { kind: 'variable' as const, text } : { kind: 'text' as const, text },
  );

  expect(buildCallArgv(createDemoWringer(), words)).toStrictEqual(argv);
});
