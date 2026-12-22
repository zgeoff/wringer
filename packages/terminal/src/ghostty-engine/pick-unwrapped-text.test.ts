import { expect, test } from 'bun:test';
import { pickUnwrappedText } from './pick-unwrapped-text.ts';

test('#pickUnwrappedText joins the rows of a wrapped line', () => {
  expect(
    pickUnwrappedText('abcde\nfg\nhi', ['abcdefg', 'hi'], { totalRows: 3, rows: 3, cols: 5 }),
  ).toBe('abcdefg\nhi');
});

test('#pickUnwrappedText keeps only the visible rows of a line that began above the screen', () => {
  expect(
    pickUnwrappedText('abcde\nfghij\nkl\nmn', ['abcdefghijkl', 'mn'], {
      totalRows: 4,
      rows: 2,
      cols: 5,
    }),
  ).toBe('kl\nmn');
});

test('#pickUnwrappedText keeps an empty line as an empty row', () => {
  expect(pickUnwrappedText('ab\n\ncd', ['ab', '', 'cd'], { totalRows: 3, rows: 3, cols: 5 })).toBe(
    'ab\n\ncd',
  );
});

test('#pickUnwrappedText keeps a space that ended a row at the wrap boundary', () => {
  expect(
    pickUnwrappedText('marble-ri\ner-5836', ['marble-ri  er-5836'], {
      totalRows: 2,
      rows: 2,
      cols: 11,
    }),
  ).toBe('marble-ri  er-5836');
});

test('#pickUnwrappedText keeps spaces that began the next row', () => {
  expect(pickUnwrappedText('ab\n  cd', ['ab   cd'], { totalRows: 2, rows: 2, cols: 3 })).toBe(
    'ab   cd',
  );
});

test.each([
  { name: 'one blank row', text: 'ab\n\ncdefg\nh', line: `ab${' '.repeat(8)}cdefgh` },
  { name: 'two blank rows', text: 'ab\n\n\ncdefg\nh', line: `ab${' '.repeat(13)}cdefgh` },
  { name: 'a blank first row', text: '\ncdefg\nh', line: `${' '.repeat(5)}cdefgh` },
  {
    name: 'a blank row to a no-break space',
    text: 'ab\n\n \u{A0}',
    line: `ab${' '.repeat(9)}\u{A0}`,
  },
  { name: 'a blank row before an indent', text: 'ab\n\n  cde\nh', line: `ab${' '.repeat(10)}cdeh` },
])('#pickUnwrappedText keeps the text of a line that wraps over $name', (row) => {
  expect(
    pickUnwrappedText(`${row.text}\nnext`, [row.line, 'next'], { totalRows: 6, rows: 6, cols: 5 }),
  ).toBe(`${row.line}\nnext`);
});
