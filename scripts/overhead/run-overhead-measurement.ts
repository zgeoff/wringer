import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { availableParallelism, cpus, tmpdir } from 'node:os';
import { join } from 'node:path';
import { renderOverheadTable } from './render-overhead-table.ts';
import type { TimedCommand, TimedRun } from './render-overhead-table.ts';

const trackedFiles = 13_000;
const filesPerFolder = 100;
const warmUpRuns = 3;
const timedRuns = 20;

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

const cliPath = join(import.meta.dir, 'verify-shop-timed.ts');

// Times each command of the shop example's verify CLI as its own process, against a new git repo of
// 13,000 tracked files, and prints the table. Every process it starts inherits the CPUs this one is
// held to, so hold it to 2 with `taskset -c 0,1`.
export async function runOverheadMeasurement(): Promise<string> {
  const repo = await mkdtemp(join(tmpdir(), 'wringer-overhead-'));

  try {
    await createTrackedFiles(repo);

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
  } finally {
    Bun.spawnSync({ cmd: ['bun', cliPath, 'down', '--json'], cwd: repo });

    await rm(repo, { recursive: true, force: true });
  }
}

async function createTrackedFiles(repo: string): Promise<void> {
  for (let folder = 0; folder < trackedFiles / filesPerFolder; folder += 1) {
    const path = join(repo, `folder-${String(folder)}`);

    await mkdir(path);

    await Promise.all(
      Array.from({ length: filesPerFolder }, (_, file) =>
        Bun.write(join(path, `file-${String(file)}.txt`), `${String(folder)} ${String(file)}\n`),
      ),
    );
  }

  // The machine's own git config, such as a hook or a signing key, stays out of the new repo.
  const git = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false'];
  const author = ['-c', 'user.name=overhead', '-c', 'user.email=overhead@example.com'];

  for (const cmd of [
    [...git, 'init', '--quiet'],
    [...git, 'add', '--all'],
    [...git, ...author, 'commit', '--quiet', '--message', 'add the tracked files'],
  ]) {
    const result = Bun.spawnSync({ cmd, cwd: repo });

    if (result.exitCode !== 0) {
      throw new Error(`${cmd.join(' ')} failed: ${result.stderr.toString()}`);
    }
  }
}

// A command that fails would time the failure, so any run that is not `ok: true` stops the
// measurement.
function runTimedCommand(repo: string, args: readonly string[]): TimedRun {
  const isHelp = args.includes('--help');
  const startedMs = performance.now();

  const result = Bun.spawnSync({
    cmd: ['bun', cliPath, ...args, ...(isHelp ? [] : ['--json'])],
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
