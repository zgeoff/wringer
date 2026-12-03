import { expect, test } from 'bun:test';
import { dirname } from 'node:path';
import { resolvePlaywrightCLI } from './resolve-playwright-cli.ts';

test('it finds the CLI and the build list of the playwright-core copy that the driver loads', () => {
  const loadedFolder = dirname(Bun.resolveSync('playwright-core', import.meta.dir));

  expect(resolvePlaywrightCLI()).toStrictEqual({
    cliPath: `${loadedFolder}/cli.js`,
    browsersPath: `${loadedFolder}/browsers.json`,
  });
});
