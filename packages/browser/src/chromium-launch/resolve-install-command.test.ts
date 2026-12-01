import { expect, test } from 'bun:test';
import { dirname } from 'node:path';
import { resolveInstallCommand } from './resolve-install-command.ts';

function setupTest() {
  return { resolve: resolveInstallCommand };
}

test('it runs the CLI of the playwright-core copy that the driver loads', () => {
  const ctx = setupTest();
  const loadedFolder = dirname(Bun.resolveSync('playwright-core', import.meta.dir));

  expect(ctx.resolve()).toBe(`bun "${loadedFolder}/cli.js" install chromium-headless-shell`);
});
