import { expect, test } from 'bun:test';
import { buildInstallArgv } from './build-install-argv.ts';

test('it runs the given CLI with the given Bun to force the headless shell build in place', () => {
  expect(buildInstallArgv('/usr/local/bin/bun', '/opt/shop/playwright-core/cli.js')).toStrictEqual([
    '/usr/local/bin/bun',
    '/opt/shop/playwright-core/cli.js',
    'install',
    '--force',
    'chromium-headless-shell',
  ]);
});
