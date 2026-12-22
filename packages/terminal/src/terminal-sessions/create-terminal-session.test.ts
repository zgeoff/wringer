import { heapStats } from 'bun:jsc';
import { expect, onTestFinished, test } from 'bun:test';
import { join } from 'node:path';
import { createTempDir } from '@zgeoff/testing/fs';
import { createGhosttyEngine } from '../create-ghostty-engine.ts';
import { readGhosttyModule } from '../read-ghostty-module.ts';
import { createTerminalSession } from './create-terminal-session.ts';

async function setupTest() {
  const directory = createTempDir('terminal-session').path;

  const module = await readGhosttyModule();

  return {
    startSession: async (argv: readonly string[]) => {
      const session = await createTerminalSession({
        id: 'tui-1',
        program: 'tui',
        argv,
        cwd: directory,
        env: process.env,
        cols: 40,
        rows: 8,
        engine: createGhosttyEngine({ module, cols: 40, rows: 8 }),
        rawLogPath: join(directory, 'raw.log'),
        reportError: () => {},
      });

      onTestFinished(async () => {
        await session.stop();
        await session.dispose();
      });

      return session;
    },
    countPromises: () => {
      Bun.gc(true);

      return heapStats().objectTypeCounts['Promise'] ?? 0;
    },
  };
}

test('it ends a wait once the program quits without a match', async () => {
  const ctx = await setupTest();
  const session = await ctx.startSession(['sleep', '0.2']);

  const result = await session.waitForScreen(
    { kind: 'text', text: 'ready' },
    60_000,
    new AbortController().signal,
  );

  expect({ match: result.match, running: session.isRunning() }).toStrictEqual({
    match: null,
    running: false,
  });
});

test('it keeps nothing of a wait that ended while the program still runs', async () => {
  const ctx = await setupTest();
  const session = await ctx.startSession(['sleep', '60']);

  const before = ctx.countPromises();

  await Promise.all(
    Array.from({ length: 1000 }, async () => {
      const caller = new AbortController();

      const waiting = session.waitForScreen({ kind: 'text', text: 'ready' }, 60_000, caller.signal);

      caller.abort();

      await waiting;
    }),
  );

  expect(ctx.countPromises() - before).toBeLessThan(500);
});

test('it refuses a key that a terminal sends nothing for, and sends none of the keys beside it', async () => {
  const ctx = await setupTest();
  const session = await ctx.startSession(['cat']);

  expect(() => {
    session.writeKeys(['r', 'ctrl+shift+a']);
  }).toThrow(expect.objectContaining({ code: 'usage' }));

  session.writeKeys(['x']);

  const result = await session.waitForScreen(
    { kind: 'text', text: 'x' },
    5000,
    new AbortController().signal,
  );

  expect(result.screen.text).toBe('x');
});
