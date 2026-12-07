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
