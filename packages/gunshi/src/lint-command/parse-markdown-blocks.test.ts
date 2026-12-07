import { expect, test } from 'bun:test';
import { parseMarkdownBlocks } from './parse-markdown-blocks.ts';

test('it splits a file into the lines outside its fences and each fenced block with its language', () => {
  const parsed = parseMarkdownBlocks(
    ['# Tea', '', '```wringer title', 'bun verify up', '```', 'After.'].join('\n'),
  );

  expect(parsed).toStrictEqual({
    prose: [
      { line: 1, text: '# Tea' },
      { line: 2, text: '' },
      { line: 6, text: 'After.' },
    ],
    blocks: [
      {
        language: 'wringer',
        line: 3,
        isNested: false,
        lines: [{ line: 4, text: 'bun verify up' }],
      },
    ],
  });
});

test('it keeps a fence with an info string inside a block as a line of the block', () => {
  const parsed = parseMarkdownBlocks(['````markdown', '```bash', 'ls', '```', '````'].join('\n'));

  expect(parsed.blocks).toStrictEqual([
    {
      language: 'markdown',
      line: 1,
      isNested: false,
      lines: [
        { line: 2, text: '```bash' },
        { line: 3, text: 'ls' },
        { line: 4, text: '```' },
      ],
    },
  ]);
});

test('it runs a fence that never closes to the end of the file', () => {
  const parsed = parseMarkdownBlocks(['```', 'bun verify up'].join('\n'));

  expect(parsed).toStrictEqual({
    prose: [],
    blocks: [
      { language: '', line: 1, isNested: false, lines: [{ line: 2, text: 'bun verify up' }] },
    ],
  });
});

test('it keeps a line that starts with > inside a block as it is', () => {
  const parsed = parseMarkdownBlocks(['```text', '> quoted', '```'].join('\n'));

  expect(parsed.blocks).toStrictEqual([
    { language: 'text', line: 1, isNested: false, lines: [{ line: 2, text: '> quoted' }] },
  ]);
});

test.each([
  ['spaces', ['  ```wringer', '  bun verify up', '  ```'], '  bun verify up'],
  ['a block quote marker', ['> ```wringer', '> bun verify up', '> ```'], '> bun verify up'],
  ['a list marker', ['- ```wringer', '  bun verify up', '  ```'], '  bun verify up'],
  [
    'a list marker inside a block quote',
    ['> 1. ```wringer', '>    bun verify up', '>    ```'],
    '>    bun verify up',
  ],
])(
  'it marks a block whose fence stands after %s as nested, and keeps its lines as the file holds them',
  (_case, lines, text) => {
    const parsed = parseMarkdownBlocks([...lines, 'After.'].join('\n'));

    expect(parsed).toStrictEqual({
      prose: [{ line: 4, text: 'After.' }],
      blocks: [{ language: 'wringer', line: 1, isNested: true, lines: [{ line: 2, text }] }],
    });
  },
);

test('it keeps a quoted fence inside a block that opened outside a quote as a line of the block', () => {
  const parsed = parseMarkdownBlocks(['```bash', '> ```', 'bun verify up', '```'].join('\n'));

  expect(parsed).toStrictEqual({
    prose: [],
    blocks: [
      {
        language: 'bash',
        line: 1,
        isNested: false,
        lines: [
          { line: 2, text: '> ```' },
          { line: 3, text: 'bun verify up' },
        ],
      },
    ],
  });
});

test('it ends a block that opened inside a block quote at the first line outside the quote', () => {
  const parsed = parseMarkdownBlocks(['> ```text', '> steep', '', '## Gotchas'].join('\n'));

  expect(parsed).toStrictEqual({
    prose: [
      { line: 3, text: '' },
      { line: 4, text: '## Gotchas' },
    ],
    blocks: [{ language: 'text', line: 1, isNested: true, lines: [{ line: 2, text: '> steep' }] }],
  });
});
