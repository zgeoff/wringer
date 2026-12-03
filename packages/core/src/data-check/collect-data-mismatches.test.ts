import { expect, test } from 'bun:test';
import { collectDataMismatches } from './collect-data-mismatches.ts';

test.each<{ name: string; expected: unknown; actual: unknown }>([
  { name: 'an equal number', expected: 1, actual: 1 },
  { name: 'an equal string', expected: 'n9a', actual: 'n9a' },
  { name: 'null', expected: null, actual: null },
  { name: 'an object with more keys', expected: { replies: 1 }, actual: { replies: 1, rows: [] } },
  {
    name: 'nested rows in order',
    expected: { rows: [{ private: 0 }, { private: 1 }] },
    actual: {
      rows: [
        { private: 0, id: 4 },
        { private: 1, id: 7 },
      ],
      rowCount: 2,
    },
  },
  { name: 'an empty object against any object', expected: {}, actual: { replies: 4 } },
  { name: 'an empty array against an empty array', expected: [], actual: [] },
])('#collectDataMismatches finds nothing for $name', (row) => {
  expect(collectDataMismatches(row.expected, row.actual, (text) => text)).toStrictEqual([]);
});

test.each<{ name: string; expected: unknown; actual: unknown; mismatches: string[] }>([
  {
    name: 'a number against its text',
    expected: { replies: 1 },
    actual: { replies: '1' },
    mismatches: ['replies: expected 1, got "1"'],
  },
  {
    name: 'a differing element value',
    expected: { rows: [{ private: 0 }, { private: 1 }] },
    actual: { rows: [{ private: 0 }, { private: 0 }] },
    mismatches: ['rows[1].private: expected 1, got 0'],
  },
  {
    name: 'an array of the wrong length',
    expected: { rows: [{ count: 1 }] },
    actual: { rows: [{ count: 1 }, { count: 2 }] },
    mismatches: ['rows: expected 1 items, got 2'],
  },
  {
    name: 'a missing key',
    expected: { replies: 1 },
    actual: {},
    mismatches: ['replies: expected 1, got nothing'],
  },
  {
    name: 'an object in place of an array',
    expected: { rows: [] },
    actual: { rows: { count: 1 } },
    mismatches: ['rows: expected [], got {"count":1}'],
  },
  {
    name: 'an array in place of an object',
    expected: { match: { row: 0 } },
    actual: { match: [0] },
    mismatches: ['match: expected {"row":0}, got [0]'],
  },
  {
    name: 'null in place of an object',
    expected: { match: {} },
    actual: { match: null },
    mismatches: ['match: expected {}, got null'],
  },
  {
    name: 'a differing value at the root',
    expected: 1,
    actual: 2,
    mismatches: ['data: expected 1, got 2'],
  },
  {
    name: 'a key that a path cannot name',
    expected: { rows: [{ 'count(*)': 1 }] },
    actual: { rows: [{ 'count(*)': 0 }] },
    mismatches: ['rows[0]["count(*)"]: expected 1, got 0'],
  },
  {
    name: 'two differing keys',
    expected: { replies: 1, unread: 0, title: 'Inbox' },
    actual: { replies: 2, unread: 3, title: 'Inbox' },
    mismatches: ['replies: expected 1, got 2', 'unread: expected 0, got 3'],
  },
])('#collectDataMismatches lists $mismatches for $name', (row) => {
  expect(collectDataMismatches(row.expected, row.actual, (text) => text)).toStrictEqual(
    row.mismatches,
  );
});

test('#collectDataMismatches cuts a long actual value to 120 characters', () => {
  const [mismatch] = collectDataMismatches(
    { body: 'short' },
    { body: 'x'.repeat(500) },
    (text) => text,
  );

  expect(mismatch).toBe(`body: expected "short", got "${'x'.repeat(118)}…`);
});

test('#collectDataMismatches scrubs a value before it cuts it, so no part of a secret is left', () => {
  const secret = 'planted-long-shop-token';
  const scrubText = (text: string) => text.replaceAll(secret, '[redacted:SHOP_TOKEN]');

  const [mismatch] = collectDataMismatches(
    { body: `${'x'.repeat(115)}${secret}` },
    { body: 'short' },
    scrubText,
  );

  expect(mismatch).toBe(`body: expected "${'x'.repeat(115)}[re…, got "short"`);
});
