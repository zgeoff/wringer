import { expect, test } from 'bun:test';
import { isOrdinaryValue } from './is-ordinary-value.ts';

test.each([
  'dark',
  'active',
  'checkout',
  'en-US',
  'last_page',
  'TRUE',
  '1',
  '-480',
  '+480',
  '1.25',
  '2026-03-01',
])('it takes %s for an ordinary value', (value) => {
  expect(isOrdinaryValue(value)).toBe(true);
});

test.each([
  '',
  'kq7mz2',
  'aZbKwQxR',
  '482913',
  '1234.56',
  '48151623',
  'planted-dark-theme',
  'abcdefghijklmnop',
  '9f1c-22ab',
])('it takes %j for a possible secret', (value) => {
  expect(isOrdinaryValue(value)).toBe(false);
});
