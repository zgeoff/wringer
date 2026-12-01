import { expect, test } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createTempDir } from '@zgeoff/testing/fs';
import { readHeadlessShellBuild } from './read-headless-shell-build.ts';

function setupTest() {
  return { folder: createTempDir('headless-shell-build').path };
}

test('it names the version and revision of the headless shell build', async () => {
  const ctx = setupTest();
  const path = join(ctx.folder, 'browsers.json');

  await writeFile(
    path,
    JSON.stringify({
      browsers: [
        { name: 'chromium', revision: '1254', browserVersion: '158.0.8127.18' },
        { name: 'chromium-headless-shell', revision: '1254', browserVersion: '158.0.8127.18' },
        { name: 'ffmpeg', revision: '1013' },
      ],
    }),
  );

  const build = await readHeadlessShellBuild(path);

  expect(build).toBe('chromium-headless-shell 158.0.8127.18 (revision 1254)');
});

test('it names the build alone when the list has no headless shell', async () => {
  const ctx = setupTest();
  const path = join(ctx.folder, 'browsers.json');

  await writeFile(
    path,
    JSON.stringify({
      browsers: [{ name: 'chromium', revision: '1254', browserVersion: '158.0.8127.18' }],
    }),
  );

  const build = await readHeadlessShellBuild(path);

  expect(build).toBe('chromium-headless-shell');
});

test('it names the revision alone when the build lists no browser version', async () => {
  const ctx = setupTest();
  const path = join(ctx.folder, 'browsers.json');

  await writeFile(
    path,
    JSON.stringify({ browsers: [{ name: 'chromium-headless-shell', revision: '1254' }] }),
  );

  const build = await readHeadlessShellBuild(path);

  expect(build).toBe('chromium-headless-shell (revision 1254)');
});

test('it names the build alone when the list does not parse', async () => {
  const ctx = setupTest();
  const path = join(ctx.folder, 'browsers.json');

  await writeFile(path, JSON.stringify({ browsers: 'all of them' }));

  const build = await readHeadlessShellBuild(path);

  expect(build).toBe('chromium-headless-shell');
});
