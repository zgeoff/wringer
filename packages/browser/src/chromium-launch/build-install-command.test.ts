import { expect, test } from 'bun:test';
import { buildInstallCommand } from './build-install-command.ts';

test('it runs the given CLI to install the headless shell build', () => {
  expect(buildInstallCommand('/opt/shop/node_modules/playwright-core/cli.js')).toBe(
    'bun "/opt/shop/node_modules/playwright-core/cli.js" install chromium-headless-shell',
  );
});
