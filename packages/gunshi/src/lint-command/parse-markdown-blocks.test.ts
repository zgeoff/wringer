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
