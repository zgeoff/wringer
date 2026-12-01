import { expect, test } from 'bun:test';
import { formatInstallCommand } from './format-install-command.ts';

test('it quotes only the arguments a shell would split or expand', () => {
  expect(
    formatInstallCommand([
      '/usr/local/bin/bun',
      "/opt/my shop/$HOME/it's/cli.js",
      'install',
      '--force',
      'chromium-headless-shell',
    ]),
  ).toBe(
    String.raw`/usr/local/bin/bun '/opt/my shop/$HOME/it'\''s/cli.js' install --force chromium-headless-shell`,
  );
});

test('it writes a command that a shell reads back as the same arguments', async () => {
  const argv = ['printf', '%s|', "/opt/my shop/$HOME/it's/cli.js", 'install'];
  const shell = Bun.spawn(['sh', '-c', formatInstallCommand(argv)], { stdout: 'pipe' });

  const output = await new Response(shell.stdout).text();

  expect(output).toBe("/opt/my shop/$HOME/it's/cli.js|install|");
});
