import { expect, test } from 'bun:test';
import { makeInstallHintLauncher } from './make-install-hint-launcher.ts';

function setupTest() {
  return { wrap: makeInstallHintLauncher };
}

test('it gives a missing browser an environment error with the given install command', async () => {
  const ctx = setupTest();

  const launch = ctx.wrap(
    () =>
      Promise.reject(
        new Error(
          "browserType.launch: Executable doesn't exist at /cache/chrome-headless-shell\nRun: npx playwright install",
        ),
      ),
    'bun /opt/shop/node_modules/playwright-core/cli.js install chromium-headless-shell',
  );

  await expect(launch()).rejects.toMatchObject({
    code: 'environment',
    message:
      'The browser that the driver needs is not installed. Install it with `bun /opt/shop/node_modules/playwright-core/cli.js install chromium-headless-shell`',
    hint: 'bun /opt/shop/node_modules/playwright-core/cli.js install chromium-headless-shell',
  });

  await expect(launch()).rejects.not.toThrow('npx playwright install');
});

test('it keeps the message of any other launch failure', async () => {
  const ctx = setupTest();

  const launch = ctx.wrap(
    () =>
      Promise.reject(
        new Error('browserType.launch: Target page, context or browser has been closed'),
      ),
    'bun /opt/shop/node_modules/playwright-core/cli.js install chromium-headless-shell',
  );

  await expect(launch()).rejects.toThrowWithMessage(
    Error,
    'browserType.launch: Target page, context or browser has been closed',
  );
});
