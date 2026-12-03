import { expect, onTestFinished, test } from 'bun:test';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { envelopeSchema } from '@wringer/core';
import { createTestRepo } from '@wringer/core/test-utils/create-test-repo.ts';

// The journey's calls run the shop's real CLI, so the test runs every command through it too, from
// a repo of its own, and stops the run at the end.
async function setupTest() {
  const repo = await createTestRepo();

  const skillFolder = join('packages', 'shop-example', 'verify-shop');
  const cliPath = join(import.meta.dir, '..', 'src', 'verify-shop.ts');
  const cli = `bun ${cliPath}`;

  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.startsWith('WRINGER_')),
  );

  const runVerify = async (...args: readonly string[]) => {
    const child = Bun.spawn([process.execPath, cliPath, ...args, '--json'], {
      cwd: repo.root,
      env,
      stdout: 'pipe',
      stderr: 'ignore',
    });

    const [stdout] = await Promise.all([new Response(child.stdout).text(), child.exited]);

    return envelopeSchema.parse(JSON.parse(stdout.trim().split('\n').at(-1) ?? ''));
  };

  onTestFinished(async () => {
    await runVerify('down');

    repo.remove();
  });

  const writeJourney = async (check: string) => {
    await mkdir(join(repo.root, skillFolder, 'references'), { recursive: true });

    await writeFile(
      join(repo.root, skillFolder, 'SKILL.md'),
      `---\nname: verify-shop\nmetadata:\n  wringer-template: 'sha256:0'\n  wringer-command: ${cli}\n---\n`,
    );

    await writeFile(
      join(repo.root, skillFolder, 'references', 'feature-list-orders.md'),
      [
        '# list-orders',
        '',
        '## Journey',
        '',
        '1. Place an order, and count it:',
        '',
        '   ```bash',
        `   ${cli} use --feature list-orders`,
        `   ID=$(${cli} action place-order --get id)`,
        `   ${check}`,
        '   ```',
        '',
        '## End state',
        '',
        'One order.',
        '',
      ].join('\n'),
    );
  };

  return { runVerify, writeJourney, cli };
}

test('it runs a shop journey as one script, and returns each call and the end state', async () => {
  const ctx = await setupTest();

  await ctx.writeJourney(`${ctx.cli} orders count --expect-data "{\\"orders\\":$ID}"`);
  await ctx.runVerify('up');
  await ctx.runVerify('doctor');

  const ran = await ctx.runVerify('journey', 'run', 'list-orders');

  expect({ ran }).toMatchObject({
    ran: {
      ok: true,
      data: {
        feature: 'list-orders',
        status: 'passed',
        commands: [
          { command: 'use', ok: true },
          { command: 'action.place-order', ok: true },
          { command: 'orders.count', ok: true },
        ],
        stop: null,
        endState: 'One order.',
      },
    },
  });
});

test('it stops a shop journey at the line whose check fails, and done refuses the verdict', async () => {
  const ctx = await setupTest();

  await ctx.writeJourney(`${ctx.cli} orders count --expect-data '{"orders":5}'`);
  await ctx.runVerify('up');
  await ctx.runVerify('doctor');

  const ran = await ctx.runVerify('journey', 'run', 'list-orders');
  const done = await ctx.runVerify('done');

  expect({ ran, done: done.error?.code }).toMatchObject({
    ran: {
      ok: false,
      error: { code: 'check-failed' },
      data: {
        status: 'failed',
        stop: {
          step: 1,
          line: 10,
          reason: 'command',
          shell: `${ctx.cli} orders count --expect-data '{"orders":5}'`,
          error: { code: 'check-failed' },
          data: { orders: 1 },
        },
      },
    },
    done: 'check-failed',
  });
});
