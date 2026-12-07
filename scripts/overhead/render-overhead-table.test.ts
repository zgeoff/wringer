import { expect, test } from 'bun:test';
import { renderOverheadTable } from './render-overhead-table.ts';

test('it renders the median and percentile 95 of the wall, driver and overhead times of a command', () => {
  const table = renderOverheadTable([
    {
      command: 'orders count',
      drives: true,
      runs: [
        { wallMs: 100.4, driverMs: 20 },
        { wallMs: 300, driverMs: 250 },
        { wallMs: 120, driverMs: 10 },
      ],
    },
  ]);

  expect(table).toBe(
    [
      '| Command | Wall, median | Wall, p95 | Driver, median | Driver, p95 | Overhead, median | Overhead, p95 | Against 150 ms |',
      '| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |',
      '| `orders count` | 120 ms | 300 ms | 20 ms | 250 ms | 80 ms | 110 ms | under |',
    ].join('\n'),
  );
});

test.each([
  { title: 'under for a percentile 95 at the limit', wallMs: [100, 120, 150], expected: 'under' },
  {
    title: 'over at p95 for a median at the limit and a percentile 95 past it',
    wallMs: [100, 150, 151],
    expected: 'over at p95',
  },
  { title: 'over for a median past the limit', wallMs: [100, 151, 200], expected: 'over' },
])('it marks the overhead of a command that drives the app as $title', (row) => {
  const table = renderOverheadTable([
    {
      command: 'http request',
      drives: true,
      runs: row.wallMs.map((wallMs) => ({ wallMs, driverMs: 0 })),
    },
  ]);

  expect(table.split('\n').at(-1)?.split(' | ').at(-1)).toBe(`${row.expected} |`);
});

test('it renders one row for each command in the order given, and a dash against the limit for one that drives nothing', () => {
  const table = renderOverheadTable([
    { command: '--help', drives: false, runs: [{ wallMs: 190, driverMs: 0 }] },
    { command: 'browser snapshot', drives: true, runs: [{ wallMs: 140, driverMs: 30 }] },
  ]);

  expect(table.split('\n').slice(2)).toStrictEqual([
    '| `--help` | 190 ms | 190 ms | 0 ms | 0 ms | 190 ms | 190 ms | - |',
    '| `browser snapshot` | 140 ms | 140 ms | 30 ms | 30 ms | 110 ms | 110 ms | under |',
  ]);
});
