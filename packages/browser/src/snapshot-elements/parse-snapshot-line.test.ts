import { expect, test } from 'bun:test';
import { parseSnapshotLine } from './parse-snapshot-line.ts';

test.each([
  {
    name: 'an element with a name',
    line: '  - button "Place order" [ref=e5]',
    parsed: { key: 'button "Place order" [ref=e5]', name: 'Place order', value: '' },
  },
  {
    name: 'an element with children',
    line: '- generic [active] [ref=e1]:',
    parsed: { key: 'generic [active] [ref=e1]', name: '', value: '' },
  },
  {
    name: 'an element with text',
    line: '  - paragraph [ref=e3]: Order 42',
    parsed: { key: 'paragraph [ref=e3]', name: '', value: 'Order 42' },
  },
  {
    name: 'a name with quotes',
    line: String.raw`  - button "Send \"now\"" [ref=e2]`,
    parsed: { key: String.raw`button "Send \"now\"" [ref=e2]`, name: 'Send "now"', value: '' },
  },
  {
    name: 'a quoted key with a value',
    line: `  - 'cell "it''s: ok" [ref=e2]': "yes: it is"`,
    parsed: { key: `cell "it's: ok" [ref=e2]`, name: "it's: ok", value: 'yes: it is' },
  },
  {
    name: 'a value with escapes',
    line: String.raw`  - text: "\"now\": C:\\x41 \x9b"`,
    parsed: { key: 'text', name: '', value: `"now": C:\\x41 ${String.fromCodePoint(0x9b)}` },
  },
  {
    name: 'a value that breaks its own quoting',
    line: '  - text: "half',
    parsed: { key: 'text', name: '', value: '"half' },
  },
])('it reads $name', (row) => {
  expect(parseSnapshotLine(row.line)).toStrictEqual(row.parsed);
});
