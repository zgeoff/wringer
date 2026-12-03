import { expect, test } from 'bun:test';
import { renderFeaturesFile } from './render-features-file.ts';

test('it renders a title and one row per feature, in the order given, with a link to its file', () => {
  const text = renderFeaturesFile([
    { name: 'brew', summary: 'Brew a pot', paths: ['src/brew/**'] },
    { name: 'pour', summary: 'Pour a cup', paths: ['src/pour/**'] },
  ]);

  expect(text).toBe(
    [
      '# Features',
      '',
      "Read a feature's file before you run its journey.",
      '',
      'Write this file with `features --markdown --get markdown`. `lint` fails a hand edit.',
      '',
      '| Feature | Summary | File |',
      '| --- | --- | --- |',
      '| brew | Brew a pot | [feature-brew.md](feature-brew.md) |',
      '| pour | Pour a cup | [feature-pour.md](feature-pour.md) |',
    ].join('\n'),
  );
});

test('it escapes a pipe in a summary and folds a line break to a space', () => {
  const text = renderFeaturesFile([
    { name: 'brew', summary: 'Brew | steep\nthe leaves', paths: ['src/**'] },
  ]);

  expect(text.split('\n').at(-1)).toBe(
    String.raw`| brew | Brew \| steep the leaves | [feature-brew.md](feature-brew.md) |`,
  );
});

test('it renders only the table header for a registry with no features', () => {
  expect(renderFeaturesFile([]).split('\n').slice(-2)).toStrictEqual([
    '| Feature | Summary | File |',
    '| --- | --- | --- |',
  ]);
});

test('it escapes a backslash before a pipe, so the row keeps its three cells', () => {
  const text = renderFeaturesFile([
    { name: 'brew', summary: String.raw`Brew \| pour`, paths: ['src/**'] },
  ]);

  expect(text.split('\n').at(-1)).toBe(
    String.raw`| brew | Brew \\\| pour | [feature-brew.md](feature-brew.md) |`,
  );

  const html = Bun.markdown.html(text);

  expect(html.match(/<td>/gu)).toHaveLength(3);
  expect(html).toContain(String.raw`<td>Brew \| pour</td>`);
});

test('it escapes a pipe in a feature name in the name cell, the link text and the link target', () => {
  const text = renderFeaturesFile([{ name: 'brew|steep', summary: 'Brew', paths: ['src/**'] }]);

  expect(text.split('\n').at(-1)).toBe(
    String.raw`| brew\|steep | Brew | [feature-brew\|steep.md](feature-brew\|steep.md) |`,
  );

  const html = Bun.markdown.html(text);

  expect(html.match(/<td>/gu)).toHaveLength(3);

  expect(html).toContain(
    '<td>brew|steep</td><td>Brew</td><td><a href="feature-brew%7Csteep.md">feature-brew|steep.md</a></td>',
  );
});

test('it escapes a # in a feature name in the link target, so the link keeps the whole file name', () => {
  const text = renderFeaturesFile([{ name: 'brew#tea', summary: 'Brew', paths: ['src/**'] }]);

  expect(text.split('\n').at(-1)).toBe(
    '| brew#tea | Brew | [feature-brew#tea.md](feature-brew%23tea.md) |',
  );

  expect(Bun.markdown.html(text)).toContain('<a href="feature-brew%23tea.md">');
});
