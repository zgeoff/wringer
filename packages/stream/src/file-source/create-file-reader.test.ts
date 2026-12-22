import { expect, onTestFinished, test } from 'bun:test';
import { appendFile, open, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createTempDir } from '@zgeoff/testing/fs';
import { createFileReader } from './create-file-reader.ts';

function setupTest() {
  const directory = createTempDir('read-file-from').path;
  const logPath = join(directory, 'app.log');
  const reader = createFileReader(logPath, (path) => open(path, 'r'));

  onTestFinished(() => reader.close());

  return { directory, logPath, readFrom: reader.read };
}

test('it reads a file from the offset to its end', async () => {
  const ctx = setupTest();

  await writeFile(ctx.logPath, 'booted\nready\n');

  const chunk = await ctx.readFrom({ offset: 7, identity: null }, 1024);

  expect({ start: chunk.start, text: new TextDecoder().decode(chunk.bytes) }).toStrictEqual({
    start: 7,
    text: 'ready\n',
  });
});

test('it reads a file that does not exist yet as empty', async () => {
  const ctx = setupTest();

  const chunk = await ctx.readFrom({ offset: 0, identity: null }, 1024);

  expect(chunk).toStrictEqual({ start: 0, identity: null, bytes: new Uint8Array() });
});

test('it reads a file that shrank below the offset from its start', async () => {
  const ctx = setupTest();

  await writeFile(ctx.logPath, 'new\n');

  const chunk = await ctx.readFrom({ offset: 40, identity: null }, 1024);

  expect({ start: chunk.start, text: new TextDecoder().decode(chunk.bytes) }).toStrictEqual({
    start: 0,
    text: 'new\n',
  });
});

test('it reads a longer file that replaced the one it read from its start', async () => {
  const ctx = setupTest();
  const replacement = join(ctx.directory, 'app.log.new');

  await writeFile(ctx.logPath, 'booted\n');

  const first = await ctx.readFrom({ offset: 0, identity: null }, 1024);

  await writeFile(replacement, 'rotated and serving\n');
  await rename(replacement, ctx.logPath);

  const chunk = await ctx.readFrom({ offset: 7, identity: first.identity }, 1024);

  expect({ start: chunk.start, text: new TextDecoder().decode(chunk.bytes) }).toStrictEqual({
    start: 0,
    text: 'rotated and serving\n',
  });
});

test('it reads at most the limit from the offset', async () => {
  const ctx = setupTest();

  await writeFile(ctx.logPath, 'booted\nready\nserving\n');

  const chunk = await ctx.readFrom({ offset: 7, identity: null }, 5);

  expect({ start: chunk.start, text: new TextDecoder().decode(chunk.bytes) }).toStrictEqual({
    start: 7,
    text: 'ready',
  });
});

test('it reads the rest of a file that was renamed before the new file at the path', async () => {
  const ctx = setupTest();

  await writeFile(ctx.logPath, 'booted\n');

  const first = await ctx.readFrom({ offset: 0, identity: null }, 1024);

  await appendFile(ctx.logPath, 'payment failed\n');
  await rename(ctx.logPath, join(ctx.directory, 'app.log.1'));
  await writeFile(ctx.logPath, 'rotated\n');

  const rest = await ctx.readFrom({ offset: 7, identity: first.identity }, 1024);
  const next = await ctx.readFrom({ offset: 22, identity: first.identity }, 1024);

  expect(
    [rest, next].map((chunk) => ({
      start: chunk.start,
      text: new TextDecoder().decode(chunk.bytes),
    })),
  ).toStrictEqual([
    { start: 7, text: 'payment failed\n' },
    { start: 0, text: 'rotated\n' },
  ]);
});

test('it reads a renamed file on while no new file is at the path', async () => {
  const ctx = setupTest();
  const renamed = join(ctx.directory, 'app.log.1');

  await writeFile(ctx.logPath, 'booted\n');

  const first = await ctx.readFrom({ offset: 0, identity: null }, 1024);

  await rename(ctx.logPath, renamed);
  await appendFile(renamed, 'closing\n');

  const chunk = await ctx.readFrom({ offset: 7, identity: first.identity }, 1024);

  expect(new TextDecoder().decode(chunk.bytes)).toBe('closing\n');
});
