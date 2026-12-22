import { expect, onTestFinished, test } from 'bun:test';
import { createGhosttyEngine } from '../create-ghostty-engine.ts';
import { readGhosttyModule } from '../read-ghostty-module.ts';
import { findScreenMatch } from './find-screen-match.ts';

async function setupTest() {
  const module = await readGhosttyModule();

  const engine = createGhosttyEngine({ module, cols: 40, rows: 8 });

  onTestFinished(() => {
    engine.dispose();
  });

  return {
    engine,
    draw: (text: string) => {
      engine.write(new TextEncoder().encode(text));
    },
  };
}

test('#findScreenMatch gives the row and column of the first text match', async () => {
  const ctx = await setupTest();

  ctx.draw('Orders\r\n\r\n 1  Teapot\r\n 2  Mug');

  expect(findScreenMatch(ctx.engine, { kind: 'text', text: 'Mug' })).toStrictEqual({
    row: 3,
    col: 4,
    text: 'Mug',
  });
});

test('#findScreenMatch gives the row and column of the first regex match', async () => {
  const ctx = await setupTest();

  ctx.draw('Orders\r\n\r\n 1  Teapot\r\n 2  Mug');

  expect(
    findScreenMatch(ctx.engine, { kind: 'regex', source: String.raw`\d  T\w+` }),
  ).toStrictEqual({
    row: 2,
    col: 1,
    text: '1  Teapot',
  });
});

test('#findScreenMatch returns null when nothing matches', async () => {
  const ctx = await setupTest();

  ctx.draw('Orders\r\n\r\n 1  Teapot\r\n 2  Mug');

  expect(findScreenMatch(ctx.engine, { kind: 'text', text: 'Kettle' })).toBeNull();
});

test.each([
  { name: 'wide characters', before: '日本 ' },
  { name: 'a flag', before: '🇫🇷 ' },
  { name: 'a joined emoji', before: '👩‍🚀 ' },
  { name: 'an emoji with a skin tone', before: '👍🏽 ' },
  { name: 'a joined emoji in grapheme mode', before: '\u{1B}[?2027h👩‍🚀 ' },
  { name: 'a Devanagari cluster', before: 'क्षि ' },
  { name: 'a combining accent', before: 'e\u{301} ' },
  { name: 'columns the program skipped', before: '\u{1B}[1;9H' },
])('#findScreenMatch gives the column where the match was drawn after $name', async (row) => {
  const ctx = await setupTest();

  ctx.draw(row.before);

  const drawnAt = ctx.engine.cursor().col;

  ctx.draw('ready');

  expect(findScreenMatch(ctx.engine, { kind: 'text', text: 'ready' })).toStrictEqual({
    row: 0,
    col: drawnAt,
    text: 'ready',
  });
});

test('#findScreenMatch gives the row on the screen after the output scrolled', async () => {
  const ctx = await setupTest();

  ctx.draw(`${'line\r\n'.repeat(20)}日本 ready`);

  expect(findScreenMatch(ctx.engine, { kind: 'text', text: 'ready' })).toStrictEqual({
    row: 7,
    col: 5,
    text: 'ready',
  });
});
