import { expect, test } from 'bun:test';
import { findShutdownFailure } from './find-shutdown-failure.ts';

test.each([
  { title: 'a `down` that passed', exitCode: 0, stdout: '{"ok":true,"command":"down"}\n' },
  {
    title: 'a `down` that found no run',
    exitCode: 3,
    stdout: '{"ok":false,"error":{"code":"not-running","message":"No run."}}\n',
  },
])('it finds no failure in $title', (row) => {
  expect(findShutdownFailure(row.exitCode, row.stdout)).toBeUndefined();
});

test.each([
  {
    title: 'the envelope of a `down` that failed',
    exitCode: 4,
    stdout: '{"event":"stopping"}\n{"ok":false,"error":{"code":"internal"}}\n',
    expected: '{"ok":false,"error":{"code":"internal"}}',
  },
  {
    title: 'the envelope of a `down` that exits 0 without passing',
    exitCode: 0,
    stdout: '{"ok":false,"error":{"code":"timeout"}}\n',
    expected: '{"ok":false,"error":{"code":"timeout"}}',
  },
  {
    title: 'the exit code of a `down` that printed nothing',
    exitCode: 137,
    stdout: '',
    expected: 'exit code 137 and no envelope',
  },
  {
    title: 'a `down` that a signal ended before it printed',
    exitCode: null,
    stdout: '',
    expected: 'a signal ended it, with no envelope',
  },
  {
    title: 'the envelope of a `down` that a signal ended after it found no run',
    exitCode: null,
    stdout: '{"ok":false,"error":{"code":"not-running"}}\n',
    expected: 'a signal ended it, after it printed {"ok":false,"error":{"code":"not-running"}}',
  },
  {
    title: 'a `down` that a signal ended after it printed that it passed',
    exitCode: null,
    stdout: '{"ok":true,"command":"down"}\n',
    expected: 'a signal ended it, after it printed {"ok":true,"command":"down"}',
  },
])('it finds $title', (row) => {
  expect(findShutdownFailure(row.exitCode, row.stdout)).toBe(row.expected);
});
