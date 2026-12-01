import { expect, test } from 'bun:test';
import { formatDataValue } from './format-data-value.ts';

test.each<{ name: string; value: unknown; text: string }>([
  { name: 'a string as it is', value: 'n9a', text: 'n9a' },
  { name: 'a number as its text', value: 12.5, text: '12.5' },
  { name: 'a boolean as its text', value: false, text: 'false' },
  { name: 'null as its JSON', value: null, text: 'null' },
  { name: 'an object as its JSON', value: { row: 2, col: 4 }, text: '{"row":2,"col":4}' },
  { name: 'an array as its JSON', value: ['id', 'text'], text: '["id","text"]' },
])('#formatDataValue writes $name', (row) => {
  expect(formatDataValue(row.value)).toBe(row.text);
});
