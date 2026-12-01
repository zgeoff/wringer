import { expect, test } from 'bun:test';
import { formatInstallCommand } from './format-install-command.ts';

test('it quotes only the arguments a shell would split', () => {
  expect(
    formatInstallCommand([
      '/usr/local/bin/bun',
      '/opt/my shop/playwright-core/cli.js',
      'install',
      '--force',
      'chromium-headless-shell',
    ]),
  ).toBe(
    '/usr/local/bin/bun "/opt/my shop/playwright-core/cli.js" install --force chromium-headless-shell',
  );
});
