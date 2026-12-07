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

  expect(text.split('\n').at(-1)).toBe('- [brew#tea](feature-brew%23tea.md): Brew');
  expect(Bun.markdown.html(text)).toContain('<a href="feature-brew%23tea.md">');
});
