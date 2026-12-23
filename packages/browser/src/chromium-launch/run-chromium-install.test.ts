import { expect, test } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { updateEnv, waitFor } from '@zgeoff/testing';
import { createTempDir } from '@zgeoff/testing/fs';
import invariant from 'tiny-invariant';
import { runChromiumInstall } from './run-chromium-install.ts';
import type { ChromiumInstallRequest } from './run-chromium-install.ts';

function setupTest() {
  const folder = createTempDir('chromium-install').path;
  const events: unknown[] = [];

  const missingBuild = new Error(
    "browserType.launch: Executable doesn't exist at /cache/chromium_headless_shell-1254/chrome-headless-shell",
  );

  return {
    folder,
    events,

    // A browser build that a successful install puts in place: the first launch finds no
    // executable, and each one after the install launches.
    makeLaunchAfterInstall: () => {
      let launches = 0;

      return () => {
        launches += 1;

        return launches === 1
          ? Promise.reject(missingBuild)
          : Promise.resolve({ close: () => Promise.resolve() });
      };
    },
    install: (request: Partial<ChromiumInstallRequest>) =>
      runChromiumInstall({
        executablePath: undefined,
        launchChromium: () => Promise.reject(missingBuild),
        installArgv: ['sh', '-c', `touch "${join(folder, 'installed')}"`],
        installCommand:
          'bun "/opt/shop/node_modules/playwright-core/cli.js" install chromium-headless-shell',
        readBuild: () => Promise.resolve('chromium-headless-shell 158.0.8127.18 (revision 1254)'),
        signal: new AbortController().signal,
        emit: (event, data) => {
          events.push({ event, data });
        },
        ...request,
      }),
    readInstalled: () => Bun.file(join(folder, 'installed')).exists(),
  };
}

test('it installs nothing when the browser launches', async () => {
  const ctx = setupTest();

  await ctx.install({ launchChromium: () => Promise.resolve({ close: () => Promise.resolve() }) });

  expect({ installed: await ctx.readInstalled(), events: ctx.events }).toStrictEqual({
    installed: false,
    events: [],
  });
});

test('it installs nothing when the user chose an executable', async () => {
  const ctx = setupTest();

  await ctx.install({ executablePath: '/opt/my-chrome' });

  expect({ installed: await ctx.readInstalled(), events: ctx.events }).toStrictEqual({
    installed: false,
    events: [],
  });
});

test('it leaves a launch that fails for another reason to the start of the run', async () => {
  const ctx = setupTest();

  await ctx.install({
    launchChromium: () =>
      Promise.reject(new Error('browserType.launch: Host system is missing dependencies')),
  });

  expect({ installed: await ctx.readInstalled(), events: ctx.events }).toStrictEqual({
    installed: false,
    events: [],
  });
});

test('it prints the build and the command, then installs a missing build', async () => {
  const ctx = setupTest();

  await ctx.install({ launchChromium: ctx.makeLaunchAfterInstall() });

  expect({ installed: await ctx.readInstalled(), events: ctx.events }).toStrictEqual({
    installed: true,
    events: [
      {
        event: 'browser-install',
        data: {
          build: 'chromium-headless-shell 158.0.8127.18 (revision 1254)',
          command:
            'bun "/opt/shop/node_modules/playwright-core/cli.js" install chromium-headless-shell',
        },
      },
    ],
  });
});

test('it runs the install with the PLAYWRIGHT_BROWSERS_PATH of this process', async () => {
  const ctx = setupTest();
  const browsersFolder = join(ctx.folder, 'browsers');
  const seenPath = join(ctx.folder, 'seen');

  updateEnv('PLAYWRIGHT_BROWSERS_PATH', browsersFolder);

  await ctx.install({
    launchChromium: ctx.makeLaunchAfterInstall(),
    installArgv: ['sh', '-c', `printf %s "$PLAYWRIGHT_BROWSERS_PATH" > "${seenPath}"`],
  });

  const seen = await readFile(seenPath, 'utf8');

  expect(seen).toBe(browsersFolder);
});

test("it fails with the install's output and the command to run by hand when the install fails", async () => {
  const ctx = setupTest();

  const installing = ctx.install({
    installArgv: ['sh', '-c', 'echo "download failed: 403 Forbidden" >&2; exit 1'],
  });

  await expect(installing).rejects.toMatchObject({
    code: 'environment',
    message:
      'The install of chromium-headless-shell 158.0.8127.18 (revision 1254) failed with exit code 1: download failed: 403 Forbidden',
    hint: 'Run `bun "/opt/shop/node_modules/playwright-core/cli.js" install chromium-headless-shell`, then start the run again.',
  });
});

test('it fails when the browser is still missing after the install', async () => {
  const ctx = setupTest();

  await expect(ctx.install({})).rejects.toMatchObject({
    code: 'environment',
    message:
      'The install of chromium-headless-shell 158.0.8127.18 (revision 1254) finished, but the driver still finds no browser to launch.',
  });
});

test('it fails with the command to run by hand when the install cannot start', async () => {
  const ctx = setupTest();
  const installing = ctx.install({ installArgv: [join(ctx.folder, 'no-such-bun')] });

  await expect(installing).rejects.toMatchObject({
    code: 'environment',
    message: expect.stringMatching(
      /^The install of chromium-headless-shell 158\.0\.8127\.18 \(revision 1254\) could not start:/u,
    ),
    hint: 'Run `bun "/opt/shop/node_modules/playwright-core/cli.js" install chromium-headless-shell`, then start the run again.',
  });
});

test("it keeps the end of each output stream, so a long one never hides the other's cause", async () => {
  const ctx = setupTest();

  const installing = ctx.install({
    installArgv: [
      'sh',
      '-c',
      'echo "download failed: 403 Forbidden"; printf "%2100s" "" | tr " " "#" >&2; exit 1',
    ],
  });

  await expect(installing).rejects.toMatchObject({
    message: expect.stringContaining(`download failed: 403 Forbidden\n${'#'.repeat(1000)}`),
  });
});

test('it starts no install once the command is cancelled', async () => {
  const ctx = setupTest();

  await Promise.allSettled([ctx.install({ signal: AbortSignal.abort() })]);

  const installed = await ctx.readInstalled();

  expect(installed).toBeFalse();
});

test('it kills a cancelled install that ignores the stop, before it gives up', async () => {
  const ctx = setupTest();

  const controller = new AbortController();

  const pidPath = join(ctx.folder, 'pid');

  const installing = ctx.install({
    installArgv: ['sh', '-c', `trap "" TERM; echo $$ > "${pidPath}"; exec sleep 30`],
    signal: controller.signal,
    stopGraceMs: 100,
  });

  const pid = await waitFor(async () => {
    const text = await readFile(pidPath, 'utf8');

    invariant(text.trim() !== '', 'The install has not started yet.');

    return Number(text.trim());
  });

  controller.abort();

  await Promise.allSettled([installing]);

  expect(() => process.kill(pid, 0)).toThrow();
});
