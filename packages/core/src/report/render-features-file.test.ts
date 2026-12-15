import { expect, test } from 'bun:test';
import { renderFeaturesFile } from './render-features-file.ts';

test('it renders a title, then a heading per area with one linked line per feature, in the order given', () => {
  const text = renderFeaturesFile([
    { name: 'brew', summary: 'Brew a pot', area: 'Kitchen' },
    { name: 'pour', summary: 'Pour a cup', area: 'Kitchen' },
    { name: 'serve', summary: 'Serve a table', area: 'Floor' },
  ]);

  expect(text).toBe(
    [
      '# Features',
      '',
      '## Kitchen',
      '',
      '- [brew](feature-brew.md): Brew a pot',
      '- [pour](feature-pour.md): Pour a cup',
      '',
      '## Floor',
      '',
      '- [serve](feature-serve.md): Serve a table',
    ].join('\n'),
  );
});

test('it puts a feature under the heading of its area when another area stands between them', () => {
  const text = renderFeaturesFile([
    { name: 'brew', summary: 'Brew a pot', area: 'Kitchen' },
    { name: 'serve', summary: 'Serve a table', area: 'Floor' },
    { name: 'pour', summary: 'Pour a cup', area: 'Kitchen' },
  ]);

  expect(text).toBe(
    [
      '# Features',
      '',
      '## Kitchen',
      '',
      '- [brew](feature-brew.md): Brew a pot',
      '- [pour](feature-pour.md): Pour a cup',
      '',
      '## Floor',
      '',
      '- [serve](feature-serve.md): Serve a table',
    ].join('\n'),
  );
});

test('it folds a line break in a summary to a space', () => {
  const text = renderFeaturesFile([
    { name: 'brew', summary: 'Brew and steep\nthe leaves', area: 'Kitchen' },
  ]);

  expect(text.split('\n').at(-1)).toBe('- [brew](feature-brew.md): Brew and steep the leaves');
});

test('it renders only the title for a registry with no features', () => {
  expect(renderFeaturesFile([])).toBe('# Features');
});

test('it escapes a # in a feature name in the link target, so the link keeps the whole file name', () => {
  const text = renderFeaturesFile([{ name: 'brew#tea', summary: 'Brew', area: 'Kitchen' }]);

  expect(text.split('\n').at(-1)).toBe(String.raw`- [brew\#tea](feature-brew%23tea.md): Brew`);
  expect(Bun.markdown.html(text)).toContain('<a href="feature-brew%23tea.md">');
});

test.each([
  ['two spaces', 'brew  tea', 'feature-brew%20%20tea.md'],
  ['a tab', 'brew\ttea', 'feature-brew%09tea.md'],
  ['a line break', 'brew\ntea', 'feature-brew%0Atea.md'],
  ['a no-break space', 'brew tea', 'feature-brew%C2%A0tea.md'],
])('it links a feature name with %s to the file of that exact name', (_case, name, target) => {
  const text = renderFeaturesFile([{ name, summary: 'Brew', area: 'Kitchen' }]);

  expect(Bun.markdown.html(text)).toContain(`<a href="${target}">`);
});

test('it escapes the Markdown in a feature name, so the link keeps its text', () => {
  const text = renderFeaturesFile([
    { name: 'invoice]paid', summary: 'Mark an invoice paid', area: 'Billing' },
    { name: 'late_fee*', summary: 'Add a late fee', area: 'Billing' },
  ]);

  expect({ lines: text.split('\n').slice(-2), html: Bun.markdown.html(text) }).toStrictEqual({
    lines: [
      String.raw`- [invoice\]paid](feature-invoice]paid.md): Mark an invoice paid`,
      String.raw`- [late\_fee\*](feature-late_fee*.md): Add a late fee`,
    ],
    html: expect.stringContaining('<a href="feature-invoice%5Dpaid.md">invoice]paid</a>'),
  });
});

test('it renders an area that ends in # under its own heading, apart from the area without it', () => {
  const text = renderFeaturesFile([
    { name: 'pay', summary: 'Pay an invoice', area: 'Billing #' },
    { name: 'refund', summary: 'Refund an invoice', area: 'Billing' },
  ]);

  expect(text).toBe(
    [
      '# Features',
      '',
      String.raw`## Billing \#`,
      '',
      '- [pay](feature-pay.md): Pay an invoice',
      '',
      '## Billing',
      '',
      '- [refund](feature-refund.md): Refund an invoice',
    ].join('\n'),
  );
});

test('it puts two areas that differ only in spacing under one heading', () => {
  const text = renderFeaturesFile([
    { name: 'pay', summary: 'Pay an invoice', area: 'Billing  desk ' },
    { name: 'refund', summary: 'Refund an invoice', area: 'Billing desk' },
  ]);

  expect(text).toBe(
    [
      '# Features',
      '',
      '## Billing desk',
      '',
      '- [pay](feature-pay.md): Pay an invoice',
      '- [refund](feature-refund.md): Refund an invoice',
    ].join('\n'),
  );
});
