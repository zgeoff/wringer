import { expect, test } from 'bun:test';
import { toComparableMarkdown } from './to-comparable-markdown.ts';

test.each([
  [
    'a padded table to its unpadded form',
    '| Feature | Summary |\n| ------- | ------- |\n| a\\|b    | One     |',
    '|Feature|Summary|\n|---|---|\n|a\\|b|One|',
  ],
  [
    'a data cell of three dashes and keeps the dashes',
    '| Feature | Summary |\n| --- | --- |\n| a | --- |',
    '|Feature|Summary|\n|---|---|\n|a|---|',
  ],
  [
    'a data cell of one dash and keeps the dash',
    '| Feature | Summary |\n| --- | --- |\n| a | - |',
    '|Feature|Summary|\n|---|---|\n|a|-|',
  ],
  [
    'the line endings, trailing spaces and blank lines at each end of a file with a title',
    '\r\n# Features  \r\n\r\nRead it.\r\n\r\n| A |\r\n| :-- |\r\n| a |\r\n\r\n',
    '# Features\n\nRead it.\n\n|A|\n|---|\n|a|',
  ],
  [
    'a run of spaces inside a cell and inside a line of text',
    '# Features\n\nRead  it.\n\n| A |\n| --- |\n| Brew  and pour |',
    '# Features\n\nRead it.\n\n|A|\n|---|\n|Brew and pour|',
  ],
])('it compacts %s', (_case, text, expected) => {
  expect(toComparableMarkdown(text)).toStrictEqual(expected);
});

test('it keeps a change to the text outside the table', () => {
  expect(toComparableMarkdown('# Features\n\n| A |\n| --- |')).not.toStrictEqual(
    toComparableMarkdown('# Feature list\n\n| A |\n| --- |'),
  );
});

test('it keeps the indent of a line indented into a code block', () => {
  expect(toComparableMarkdown('| A |\n| --- |')).not.toStrictEqual(
    toComparableMarkdown('    | A |\n    | --- |'),
  );
});

test('it keeps a run of spaces inside a code span', () => {
  expect(toComparableMarkdown('| A |\n| --- |\n| `brew  tea` |')).not.toStrictEqual(
    toComparableMarkdown('| A |\n| --- |\n| `brew tea` |'),
  );
});
