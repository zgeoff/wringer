import { expect, onTestFinished, test } from 'bun:test';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createTestRepo } from '@wringer/core/test-utils/create-test-repo.ts';
import { createCLIRunner } from '../test-utils/create-cli-runner.ts';
import { journeyResultSchema } from './types.ts';

// These tests run `journey run` through the demo repo's real CLI, whose journey calls the same CLI,
// so the script, its calls and the run log are the ones a repo gets.
async function setupTest() {
  const repo = await createTestRepo();

  const script = join(import.meta.dir, '..', 'test-utils', 'demo-cli.ts');
  const cli = `${process.execPath} ${script}`;
  const skillFolder = join(repo.root, '.claude', 'skills', 'verify');

  // A journey call reads its journey from the environment, so the test's own stays out.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.startsWith('WRINGER_')),
  );

  const runner = createCLIRunner({ script, cwd: repo.root, env, onCleanup: onTestFinished });

  onTestFinished(async () => {
    await runner.runToEnd(['down', '--target', 'local'], 10_000);

    repo.remove();
  });

  return {
    cli,
    run: runner.run,
    runWithEnv: (extra: Readonly<Record<string, string>>, ...argv: readonly string[]) =>
      createCLIRunner({
        script,
        cwd: repo.root,
        env: { ...env, ...extra },
        onCleanup: onTestFinished,
      }).run(...argv),
    writeJourney: async (lines: readonly string[]) => {
      await mkdir(join(skillFolder, 'references'), { recursive: true });

      await writeFile(
        join(skillFolder, 'SKILL.md'),
        `---\nname: verify\nmetadata:\n  wringer-template: 'sha256:0'\n  wringer-command: ${cli}\n---\n`,
      );

      await writeFile(
        join(skillFolder, 'references', 'feature-greeting.md'),
        [
          '# greeting',
          '',
          '## Journey',
          '',
          '```bash',
          ...lines,
          '```',
          '',
          '## End state',
          '',
          'A greeting.',
          '',
        ].join('\n'),
      );
    },

    // Every file the journey runs left in the state folder, joined.
    readJourneyFiles: async (): Promise<string> => {
      const runs = join(repo.root, '.wringer', 'runs');

      const names = await readdir(runs, { recursive: true });

      const texts = await Promise.all(
        names
          .filter((name) => name.includes('journeys/') && name.endsWith('.log'))
          .map((name) => readFile(join(runs, name), 'utf8')),
      );

      return texts.join('\n');
    },
  };
}

test('it keeps a secret out of the journey files and the stop, in each form bash prints it', async () => {
  const ctx = await setupTest();

  await ctx.writeJourney([`printf '%s\\n' "$DEMO_API_TOKEN"`, `false "$DEMO_API_TOKEN"`]);
  await ctx.run('up');
  await ctx.run('doctor');

  const result = await ctx.runWithEnv(
    { DEMO_API_TOKEN: "planted'demo\ntoken" },
    'journey',
    'run',
    'greeting',
  );

  const files = await ctx.readJourneyFiles();

  expect({
    shell: journeyResultSchema.parse(result.envelope.data).stop?.shell,
    filesHoldSecret: files.includes('planted'),
    filesHoldRedacted: files.includes('[redacted:DEMO_API_TOKEN]'),
  }).toStrictEqual({
    shell: "false $'[redacted:DEMO_API_TOKEN]'",
    filesHoldSecret: false,
    filesHoldRedacted: true,
  });
});

test('it keeps a secret that starts with a byte order mark out of the journey files', async () => {
  const ctx = await setupTest();

  await ctx.writeJourney([`printf '%s' "$DEMO_API_TOKEN"`]);
  await ctx.run('up');
  await ctx.run('doctor');

  const byteOrderMark = String.fromCodePoint(0xfe_ff);

  await ctx.runWithEnv(
    { DEMO_API_TOKEN: `${byteOrderMark}planted-demo-token` },
    'journey',
    'run',
    'greeting',
  );

  const files = await ctx.readJourneyFiles();

  expect(files.includes('planted')).toBe(false);
});

test('it stops a journey that runs out of time with a timeout stop in its data', async () => {
  const ctx = await setupTest();

  await ctx.writeJourney(['sleep 10']);
  await ctx.run('up');
  await ctx.run('doctor');

  const result = await ctx.run('journey', 'run', 'greeting', '--timeout-ms=500');

  expect({
    code: result.envelope.error?.code,
    stop: journeyResultSchema.parse(result.envelope.data).stop?.reason,
  }).toStrictEqual({ code: 'check-failed', stop: 'timeout' });
});

test('it runs a short journey to its end under a short budget', async () => {
  const ctx = await setupTest();

  await ctx.writeJourney(['sleep 0.4']);
  await ctx.run('up');
  await ctx.run('doctor');

  const result = await ctx.run('journey', 'run', 'greeting', '--timeout-ms=1200');

  expect(journeyResultSchema.parse(result.envelope.data).status).toBe('passed');
});

test('it answers with a timeout stop when a command outside the process group holds the pipes', async () => {
  const ctx = await setupTest();

  await ctx.writeJourney(['setsid sleep 5 &', 'sleep 10']);
  await ctx.run('up');
  await ctx.run('doctor');

  const result = await ctx.run('journey', 'run', 'greeting', '--timeout-ms=2000');

  expect({
    code: result.envelope.error?.code,
    stop: journeyResultSchema.safeParse(result.envelope.data).data?.stop?.reason,
  }).toStrictEqual({ code: 'check-failed', stop: 'timeout' });
});

test('it keeps a judge item whose text went to a payload file, with the text read back', async () => {
  const ctx = await setupTest();

  await ctx.writeJourney([`${ctx.cli} judge "$(printf 'x%.0s' {1..40000})"`]);
  await ctx.run('up');
  await ctx.run('doctor');

  const result = await ctx.run('journey', 'run', 'greeting');

  const [judged] = journeyResultSchema.parse(result.envelope.data).judge;

  expect({
    start: judged?.text?.slice(0, 3),
    truncatedPath: judged?.truncatedPath,
  }).toStrictEqual({ start: 'xxx', truncatedPath: expect.any(String) });
});
