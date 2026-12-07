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

test('it renders the mean of the two middle times as the median of an even count of runs', () => {
  const table = renderOverheadTable([
    {
      command: 'orders count',
      drives: true,
      runs: [
        { wallMs: 100, driverMs: 20 },
        { wallMs: 110, driverMs: 20 },
        { wallMs: 130, driverMs: 20 },
        { wallMs: 140, driverMs: 20 },
      ],
    },
  ]);

  expect(table.split('\n').at(-1)).toBe(
    '| `orders count` | 120 ms | 140 ms | 20 ms | 20 ms | 100 ms | 120 ms | under |',
  );
});

test.each([
  {
    title: 'a percentile 95 at the limit',
    wallMs: [100, 120, 150],
    expected: '120 ms | 150 ms | under',
  },
  {
    title: 'a median that rounds down to the limit',
    wallMs: [150.4, 150.4, 150.4],
    expected: '150 ms | 150 ms | under',
  },
  {
    title: 'a median that rounds up past the limit',
    wallMs: [150.5, 150.5, 150.5],
    expected: '151 ms | 151 ms | over',
  },
  {
    title: 'a median at the limit and a percentile 95 past it',
    wallMs: [100, 150, 151],
    expected: '150 ms | 151 ms | over at p95',
  },
  {
    title: 'a median past the limit',
    wallMs: [100, 151, 200],
    expected: '151 ms | 200 ms | over',
  },
])('it prints the overhead of $title as $expected', (row) => {
  const table = renderOverheadTable([
    {
      command: 'http request',
      drives: true,
      runs: row.wallMs.map((wallMs) => ({ wallMs, driverMs: 0 })),
    },
  ]);

  expect(table.split('\n').at(-1)).toEndWith(`| 0 ms | 0 ms | ${row.expected} |`);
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
