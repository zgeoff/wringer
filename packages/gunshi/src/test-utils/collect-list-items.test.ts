import { expect, test } from 'bun:test';
import { collectListItems } from './collect-list-items.ts';

test('it joins the wrapped lines of an item, and ends the item at a line with no indent', () => {
  const text = [
    'Brew the tea:',
    '',
    '- Fill the kettle,',
    '  and  boil it.',
    '- Warm the pot.',
    'Then pour.',
    '   - Stir once.',
  ].join('\n');

  expect(collectListItems(text)).toStrictEqual([
    'Fill the kettle, and boil it.',
    'Warm the pot.',
    'Stir once.',
  ]);
});
