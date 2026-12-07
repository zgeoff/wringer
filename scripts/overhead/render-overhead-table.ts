import { pickPercentile } from './pick-percentile.ts';

// One run of a command: the whole time of its process, and the part its driver spent on the app.
export interface TimedRun {
  readonly wallMs: number;
  readonly driverMs: number;
}

export interface TimedCommand {
  readonly command: string;

  // True for a command that drives the app, which the limit applies to.
  readonly drives: boolean;
  readonly runs: readonly TimedRun[];
}

// The overhead a command that drives the app may cost before commands that the run's supervisor
// serves are worth a design.
const overheadLimitMs = 150;

const header = [
  `| Command | Wall, median | Wall, p95 | Driver, median | Driver, p95 | Overhead, median | Overhead, p95 | Against ${String(overheadLimitMs)} ms |`,
  '| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |',
];

// A Markdown table with one row for each command, in whole milliseconds. A run's overhead is its
// wall time less its driver time, so the overhead columns are percentiles of that difference, and
// never the difference of two percentiles.
export function renderOverheadTable(commands: readonly TimedCommand[]): string {
  const rows = commands.map((timed) => {
    const overheads = timed.runs.map((run) => run.wallMs - run.driverMs);

    const columns = [
      timed.runs.map((run) => run.wallMs),
      timed.runs.map((run) => run.driverMs),
      overheads,
    ];

    const cells = columns.flatMap((samples) => [
      formatMs(pickPercentile(samples, 50)),
      formatMs(pickPercentile(samples, 95)),
    ]);

    const against = timed.drives ? pickLimitResult(overheads) : '-';

    return `| \`${timed.command}\` | ${cells.join(' | ')} | ${against} |`;
  });

  return [...header, ...rows].join('\n');
}

function formatMs(valueMs: number): string {
  return `${String(Math.round(valueMs))} ms`;
}

function pickLimitResult(overheads: readonly number[]): string {
  if (pickPercentile(overheads, 50) > overheadLimitMs) {
    return 'over';
  }

  return pickPercentile(overheads, 95) > overheadLimitMs ? 'over at p95' : 'under';
}
