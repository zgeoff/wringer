import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { z } from 'zod';

async function setupTest() {
  const manifest: unknown = await Bun.file(join(import.meta.dir, 'package.json')).json();

  const packageScripts = z.object({ scripts: z.record(z.string(), z.string()) }).parse(manifest);

  return { scriptNames: Object.keys(packageScripts.scripts) };
}

// checks.yml runs the shared checks itself, so a check:* script beside the docs one is dead.
test('it keeps no check script but check:docs', async () => {
  const ctx = await setupTest();

  expect(ctx.scriptNames.filter((name) => name.startsWith('check:'))).toStrictEqual(['check:docs']);
});
