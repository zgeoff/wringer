import { expect, test } from 'bun:test';
import { join } from 'node:path';

test('it loads no Playwright module when a process imports the driver', () => {
  const script = `
    await import(${JSON.stringify(join(import.meta.dir, 'index.ts'))});
    const loaded = Object.keys(require.cache).filter((path) => path.includes('playwright-core'));
    process.stdout.write(JSON.stringify(loaded));
  `;

  const result = Bun.spawnSync({ cmd: [process.execPath, '--eval', script] });

  expect({ exitCode: result.exitCode, loaded: result.stdout.toString() }).toStrictEqual({
    exitCode: 0,
    loaded: '[]',
  });
});
