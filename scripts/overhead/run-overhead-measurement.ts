import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { availableParallelism, cpus, tmpdir } from 'node:os';
import { join } from 'node:path';
import { findShutdownFailure } from './find-shutdown-failure.ts';
import { renderOverheadTable } from './render-overhead-table.ts';
import type { TimedCommand, TimedRun } from './render-overhead-table.ts';

const trackedFiles = 13_000;
const filesPerFolder = 100;
const warmUpRuns = 3;
const timedRuns = 20;
const checkout = join(import.meta.dir, '..', '..');
const cliFile = join('scripts', 'overhead', 'verify-shop-timed.ts');

// What the scratch repo tracks, copied from this checkout: the shop example's registry, app and
// skill, and the timed CLI.
const copiedFolders = [
  join('packages', 'shop-example', 'src'),
  join('packages', 'shop-example', 'verify-shop'),
  join('scripts', 'overhead'),
];

// What the scratch repo links to and ignores, as a repo that installs wringer ignores its
// `node_modules`: the shop example's dependencies, and the package the timed CLI imports by path.
const linkedFolders = [
  join('packages', 'shop-example', 'node_modules'),
  join('packages', 'gunshi'),
];

// Times each command of the shop example's verify CLI as its own process, in a new git repo of
// 13,000 tracked files that holds the registry and the app, and prints the table. Every process it
// starts inherits the CPUs this one is held to, so hold it to 2 with `taskset -c 0,1`.
export async function runOverheadMeasurement(): Promise<string> {
  const repo = await mkdtemp(join(tmpdir(), 'wringer-overhead-'));

  try {
    await createScratchRepo(repo);
  } catch (error) {
    await rm(repo, { recursive: true, force: true });

    throw error;
  }

  const measured = runMeasuredCommands(repo);
  const down = Bun.spawnSync({ cmd: ['bun', join(repo, cliFile), 'down', '--json'], cwd: repo });
  const shutdownFailure = findShutdownFailure(down.exitCode, down.stdout.toString());

  // The folder holds the state of a run that may still be alive, so it stays for whoever stops it.
  if (shutdownFailure !== undefined) {
    throw new Error(
      `\`down\` failed, so the app and the supervisor may still run. Stop them, then remove ${repo}. \`down\` answered: ${shutdownFailure}`,
      { cause: measured instanceof Error ? measured : undefined },
    );
  }

  await rm(repo, { recursive: true, force: true });

  if (measured instanceof Error) {
    throw measured;
  }

  return measured;
}

async function createScratchRepo(repo: string): Promise<void> {
  for (const folder of copiedFolders) {
    await cp(join(checkout, folder), join(repo, folder), { recursive: true });
  }

  for (const folder of linkedFolders) {
    await symlink(join(checkout, folder), join(repo, folder));
  }

  await Bun.write(
    join(repo, '.gitignore'),
    ['.wringer/', ...linkedFolders.map((folder) => `/${folder}`), ''].join('\n'),
  );

  runGit(repo, ['init', '--quiet']);
  runGit(repo, ['add', '--all']);

  await createFillerFiles(repo, trackedFiles - countTrackedFiles(repo));

  runGit(repo, ['add', '--all']);
  runGit(repo, ['commit', '--quiet', '--message', 'add the tracked files']);

  const tracked = countTrackedFiles(repo);

  if (tracked !== trackedFiles) {
    throw new Error(`The scratch repo tracks ${String(tracked)} files.`);
  }
}

// The machine's own git config, such as a hook or a signing key, stays out of the scratch repo.
const gitConfig = [
  ['core.hooksPath', '/dev/null'],
  ['commit.gpgsign', 'false'],
  ['user.name', 'overhead'],
  ['user.email', 'overhead@example.com'],
].flatMap(([key, value]) => ['-c', `${String(key)}=${String(value)}`]);

function runGit(repo: string, args: readonly string[]): string {
  const result = Bun.spawnSync({ cmd: ['git', ...gitConfig, ...args], cwd: repo });

  if (result.exitCode !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${result.stderr.toString()}`);
  }

  return result.stdout.toString();
}

async function createFillerFiles(repo: string, count: number): Promise<void> {
  for (let first = 0; first < count; first += filesPerFolder) {
    const path = join(repo, `folder-${String(first / filesPerFolder)}`);

    await mkdir(path);

    await Promise.all(
      Array.from({ length: Math.min(filesPerFolder, count - first) }, (_, file) =>
        Bun.write(join(path, `file-${String(file)}.txt`), `${String(first + file)}\n`),
      ),
    );
  }
}

function countTrackedFiles(repo: string): number {
  return runGit(repo, ['ls-files']).split('\n').filter(Boolean).length;
}

interface MeasuredCommand {
  readonly name: string;
  readonly drives: boolean;
  readonly args: readonly string[];
}

// `--help` is the floor: it loads the registry and prints, and reads no run. `done` drives nothing,
// and is here for the cost of its read of the worktree's tree.
const commands: readonly MeasuredCommand[] = [
  { name: '--help', drives: false, args: ['--help'] },
  { name: 'orders count', drives: true, args: ['orders', 'count'] },
  { name: 'http request', drives: true, args: ['http', 'request', '--path', '/api/orders'] },
  { name: 'browser snapshot', drives: true, args: ['browser', 'snapshot'] },
  { name: 'done', drives: false, args: ['done', '--checked', 'Timed the commands.'] },
];

// The table, or the failure that stopped the measurement, which the caller throws once the run is
// stopped.
function runMeasuredCommands(repo: string): string | Error {
  try {
    for (const args of [
      ['use', '--target', 'local'],
      ['up'],
      ['doctor'],
      ['use', '--feature', 'place-order'],
      ['browser', 'goto', '/'],
    ]) {
      runTimedCommand(repo, args);
    }

    const timed = commands.map((command): TimedCommand => {
      const runs = Array.from({ length: warmUpRuns + timedRuns }, () =>
        runTimedCommand(repo, command.args),
      );

      // A drive that reports no driver time would show its whole wall time as overhead.
      if (command.drives && runs.some((run) => run.driverMs === 0)) {
        throw new Error(`\`${command.name}\` reported no driver time.`);
      }

      return { command: command.name, drives: command.drives, runs: runs.slice(warmUpRuns) };
    });

    return [
      `${String(availableParallelism())} CPUs of ${cpus()[0]?.model ?? 'an unknown model'}, Bun ${Bun.version}, ${String(trackedFiles)} tracked files, ${String(timedRuns)} runs after ${String(warmUpRuns)} warm-up runs`,
      '',
      renderOverheadTable(timed),
    ].join('\n');
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error));
  }
}

// A command that fails would time the failure, so any run that is not `ok: true` stops the
// measurement.
function runTimedCommand(repo: string, args: readonly string[]): TimedRun {
  const isHelp = args.includes('--help');
  const startedMs = performance.now();

  const result = Bun.spawnSync({
    cmd: ['bun', join(repo, cliFile), ...args, ...(isHelp ? [] : ['--json'])],
    cwd: repo,
  });

  const wallMs = performance.now() - startedMs;
  const stdout = result.stdout.toString();

  const driverMs = /^driver-ms (?<elapsed>[\d.]+)$/mu.exec(result.stderr.toString())?.groups?.[
    'elapsed'
  ];

  const passed =
    result.exitCode === 0 && (isHelp || stdout.trimEnd().split('\n').at(-1)?.includes('"ok":true'));

  if (passed !== true || driverMs === undefined) {
    throw new Error(`\`${args.join(' ')}\` failed: ${stdout}${result.stderr.toString()}`);
  }

  return { wallMs, driverMs: Number(driverMs) };
}

if (import.meta.main) {
  process.stdout.write(`${await runOverheadMeasurement()}\n`);
}
