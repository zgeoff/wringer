import { expect, test } from 'bun:test';
import { pickFallbackSocketFolder } from './pick-fallback-socket-folder.ts';

test.each([
  { name: 'a short folder', folder: '/var/tmp', expected: '/var/tmp' },
  {
    name: 'a folder whose socket path is exactly 100 bytes',
    folder: `/${'a'.repeat(79)}`,
    expected: `/${'a'.repeat(79)}`,
  },
  {
    name: 'a folder whose socket path is 101 bytes',
    folder: `/${'a'.repeat(80)}`,
    expected: '/tmp',
  },
  {
    name: 'a folder of multi-byte characters, short in characters and long in bytes',
    folder: `/${'é'.repeat(40)}`,
    expected: '/tmp',
  },
])('it picks the right folder for $name', (row) => {
  expect(pickFallbackSocketFolder(row.folder)).toBe(row.expected);
});
