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
    blocks: [{ language: 'wringer', line: 3, lines: [{ line: 4, text: 'bun verify up' }] }],
  });
});

test('it keeps a fence with an info string inside a block as a line of the block', () => {
  const parsed = parseMarkdownBlocks(['````markdown', '```bash', 'ls', '```', '````'].join('\n'));

  expect(parsed.blocks).toStrictEqual([
    {
      language: 'markdown',
      line: 1,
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
    blocks: [{ language: '', line: 1, lines: [{ line: 2, text: 'bun verify up' }] }],
  });
});

test('it reads a fence inside a block quote as a block, without the quote markers', () => {
  const parsed = parseMarkdownBlocks(
    ['> Brew:', '>', '> ```wringer', '> bun verify up', '>', '> ```', '> After.'].join('\n'),
  );

  expect(parsed).toStrictEqual({
    prose: [
      { line: 1, text: '> Brew:' },
      { line: 2, text: '>' },
      { line: 7, text: '> After.' },
    ],
    blocks: [
      {
        language: 'wringer',
        line: 3,
        lines: [
          { line: 4, text: 'bun verify up' },
          { line: 5, text: '' },
        ],
      },
    ],
  });
});

test('it ends a block inside a block quote at the first line outside the quote', () => {
  const parsed = parseMarkdownBlocks(['> ```bash', '> ls', 'After.'].join('\n'));

  expect(parsed).toStrictEqual({
    prose: [{ line: 3, text: 'After.' }],
    blocks: [{ language: 'bash', line: 1, lines: [{ line: 2, text: 'ls' }] }],
  });
});

test('it keeps a line that starts with > inside a block outside a quote as it is', () => {
  const parsed = parseMarkdownBlocks(['```text', '> quoted', '```'].join('\n'));

  expect(parsed.blocks).toStrictEqual([
    { language: 'text', line: 1, lines: [{ line: 2, text: '> quoted' }] },
  ]);
});

test('it ends a block inside a second block quote at the first line of the outer quote alone', () => {
  const parsed = parseMarkdownBlocks(
    ['> > ```text', '> > steep', '> ```wringer', '> bun verify up', '> ```'].join('\n'),
  );

  expect(parsed).toStrictEqual({
    prose: [],
    blocks: [
      { language: 'text', line: 1, lines: [{ line: 2, text: 'steep' }] },
      { language: 'wringer', line: 3, lines: [{ line: 4, text: 'bun verify up' }] },
    ],
  });
});

test('it keeps a > beyond the quote of the fence as text of the block', () => {
  const parsed = parseMarkdownBlocks(['> ```text', '> > steep', '> ```', 'After.'].join('\n'));

  expect(parsed).toStrictEqual({
    prose: [{ line: 4, text: 'After.' }],
    blocks: [{ language: 'text', line: 1, lines: [{ line: 2, text: '> steep' }] }],
  });
});

test('it ends a block inside a list item at the first line left of the text of the item', () => {
  const parsed = parseMarkdownBlocks(
    ['- Brew:', '  ```text', '  steep', '', '```wringer', 'bun verify up', '```'].join('\n'),
  );

  expect(parsed).toStrictEqual({
    prose: [{ line: 1, text: '- Brew:' }],
    blocks: [
      {
        language: 'text',
        line: 2,
        lines: [
          { line: 3, text: '  steep' },
          { line: 4, text: '' },
        ],
      },
      { language: 'wringer', line: 5, lines: [{ line: 6, text: 'bun verify up' }] },
    ],
  });
});

test('it ends a block inside a nested list item at the next item of the outer list', () => {
  const parsed = parseMarkdownBlocks(
    [
      '1. Brew:',
      '   - Steep:',
      '     ```text',
      '     steep',
      '   - Pour:',
      '     ```wringer',
      '     bun verify up',
      '     ```',
    ].join('\n'),
  );

  expect(parsed.blocks).toStrictEqual([
    { language: 'text', line: 3, lines: [{ line: 4, text: '     steep' }] },
    { language: 'wringer', line: 6, lines: [{ line: 7, text: '     bun verify up' }] },
  ]);
});

test.each([
  ['a list marker', ['- ```wringer', '  bun verify up', '  ```'], '  bun verify up'],
  [
    'a list marker inside a block quote',
    ['> - ```wringer', '>   bun verify up', '>   ```'],
    '  bun verify up',
  ],
  [
    'a block quote inside a list item',
    ['- > ```wringer', '  > bun verify up', '  > ```'],
    'bun verify up',
  ],
])('it reads a fence that stands after %s as a block', (_case, lines, text) => {
  const parsed = parseMarkdownBlocks(lines.join('\n'));

  expect(parsed).toStrictEqual({
    prose: [],
    blocks: [{ language: 'wringer', line: 1, lines: [{ line: 2, text }] }],
  });
});

test('it ends a block whose fence stands four spaces in at the first line left of the fence', () => {
  const parsed = parseMarkdownBlocks(
    ['Brew:', '', '    ```text', '    steep', '', '```wringer', 'bun verify up', '```'].join('\n'),
  );

  expect(parsed.blocks).toStrictEqual([
    {
      language: 'text',
      line: 3,
      lines: [
        { line: 4, text: '    steep' },
        { line: 5, text: '' },
      ],
    },
    { language: 'wringer', line: 6, lines: [{ line: 7, text: 'bun verify up' }] },
  ]);
});

test('it keeps a top-level block with a line left of its fence whole', () => {
  const parsed = parseMarkdownBlocks(['  ```text', 'steep', '  ```', 'After.'].join('\n'));

  expect(parsed).toStrictEqual({
    prose: [{ line: 4, text: 'After.' }],
    blocks: [{ language: 'text', line: 1, lines: [{ line: 2, text: 'steep' }] }],
  });
});
