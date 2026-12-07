import { getMedian } from './get-median.ts';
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
    const overhead = pickRoundedTimes(timed.runs.map((run) => run.wallMs - run.driverMs));

    const cells = [
      pickRoundedTimes(timed.runs.map((run) => run.wallMs)),
      pickRoundedTimes(timed.runs.map((run) => run.driverMs)),
      overhead,
    ].flatMap((times) => [`${String(times.medianMs)} ms`, `${String(times.p95Ms)} ms`]);

    const against = timed.drives ? pickLimitResult(overhead) : '-';

    return `| \`${timed.command}\` | ${cells.join(' | ')} | ${against} |`;
  });

  return [...header, ...rows].join('\n');
}

interface RoundedTimes {
  readonly medianMs: number;
  readonly p95Ms: number;
}

function pickRoundedTimes(samples: readonly number[]): RoundedTimes {
  return {
    medianMs: Math.round(getMedian(samples)),
    p95Ms: Math.round(pickPercentile(samples, 95)),
  };
}

// The result comes from the rounded times the row prints, so the two never disagree.
function pickLimitResult(overhead: RoundedTimes): string {
  if (overhead.medianMs > overheadLimitMs) {
    return 'over';
  }

  return overhead.p95Ms > overheadLimitMs ? 'over at p95' : 'under';
}
