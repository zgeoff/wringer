import { expect, test } from 'bun:test';
import { checkFeatureFile } from './check-feature-file.ts';

test('it returns nothing for a file with its title, an opening paragraph and the four sections in order', () => {
  const text = [
    '# brew',
    '',
    'A cook brews a pot of tea.',
    '',
    '## Sub-features',
    '',
    '- steep: the leaves steep for four minutes.',
    '',
    '## How a user reaches it',
    '',
    '- Press Brew on the kettle page.',
    '',
    '## How to drive it',
    '',
    '```wringer',
    'bun verify kettle fill',
    '```',
    '',
    '## Gotchas',
    '',
    '- The kettle keeps its heat between runs.',
  ].join('\n');

  expect(checkFeatureFile(text, 'brew')).toStrictEqual([]);
});

test('it reports a file with no title, and each of the four sections it lacks', () => {
  expect(checkFeatureFile('A cook brews a pot of tea.\n', 'brew')).toStrictEqual([
    { line: 1, problem: 'The file has no title. Start it with `# brew`.' },
    {
      line: 1,
      problem: `The file has no \`## Sub-features\` section. A feature file has \`## Sub-features\`, \`## How a user reaches it\`, \`## How to drive it\`, \`## Gotchas\`, in that order, as \`guide create\` says.`,
    },
    {
      line: 1,
      problem: `The file has no \`## How a user reaches it\` section. A feature file has \`## Sub-features\`, \`## How a user reaches it\`, \`## How to drive it\`, \`## Gotchas\`, in that order, as \`guide create\` says.`,
    },
    {
      line: 1,
      problem: `The file has no \`## How to drive it\` section. A feature file has \`## Sub-features\`, \`## How a user reaches it\`, \`## How to drive it\`, \`## Gotchas\`, in that order, as \`guide create\` says.`,
    },
    {
      line: 1,
      problem: `The file has no \`## Gotchas\` section. A feature file has \`## Sub-features\`, \`## How a user reaches it\`, \`## How to drive it\`, \`## Gotchas\`, in that order, as \`guide create\` says.`,
    },
  ]);
});

test('it reports a title that differs from the name, a second title and a missing opening paragraph', () => {
  const text = [
    '# Brew a pot',
    '',
    '## Sub-features',
    '## How a user reaches it',
    '## How to drive it',
    '## Gotchas',
    '',
    '# steep',
  ].join('\n');

  expect(checkFeatureFile(text, 'brew')).toStrictEqual([
    {
      line: 1,
      problem: "The title is `Brew a pot`, and it must be the feature's name, `brew`.",
    },
    {
      line: 8,
      problem: "The file has a second `#` title, `steep`. Keep one title, the feature's name.",
    },
    {
      line: 1,
      problem:
        'The file has no opening paragraph. Say in a paragraph under the title what the feature does for a user.',
    },
  ]);
});

test('it reports a section that a feature file lacks a place for, and a section written twice', () => {
  const text = [
    '# brew',
    'A cook brews a pot of tea.',
    '## Sub-features',
    '## How a user reaches it',
    '## Journey',
    '## How to drive it',
    '## Gotchas',
    '## Gotchas',
  ].join('\n');

  expect(checkFeatureFile(text, 'brew')).toStrictEqual([
    {
      line: 5,
      problem: `A feature file has no \`## Journey\` section here. It has \`## Sub-features\`, \`## How a user reaches it\`, \`## How to drive it\`, \`## Gotchas\`, once each. Move the section's text into one of them, or into the feature file of its own feature.`,
    },
    {
      line: 8,
      problem: `A feature file has no \`## Gotchas\` section here. It has \`## Sub-features\`, \`## How a user reaches it\`, \`## How to drive it\`, \`## Gotchas\`, once each. Move the section's text into one of them, or into the feature file of its own feature.`,
    },
  ]);
});

test('it reports the first section that stands out of order', () => {
  const text = [
    '# brew',
    'A cook brews a pot of tea.',
    '## Sub-features',
    '## How to drive it',
    '## How a user reaches it',
    '## Gotchas',
  ].join('\n');

  expect(checkFeatureFile(text, 'brew')).toStrictEqual([
    {
      line: 4,
      problem: `\`## How to drive it\` is out of order. Put the sections in this order: \`## Sub-features\`, \`## How a user reaches it\`, \`## How to drive it\`, \`## Gotchas\`.`,
    },
  ]);
});

test.each(['bash', 'sh'])(
  'it reports a %s block, and says to move a command to a wringer block and a check to a test',
  (language) => {
    const text = [
      '# brew',
      'A cook brews a pot of tea.',
      '## Sub-features',
      '## How a user reaches it',
      '## How to drive it',
      `\`\`\`${language}`,
      'bun verify kettle fill',
      '```',
      '## Gotchas',
    ].join('\n');

    expect(checkFeatureFile(text, 'brew')).toStrictEqual([
      {
        line: 6,
        problem: `A feature file holds no \`${language}\` block. Move each command to a \`wringer\` block, one whole command to a line, and move an exact check to a test.`,
      },
    ]);
  },
);

test('it reads a heading inside a code block as text of the block', () => {
  const text = [
    '# brew',
    'A cook brews a pot of tea.',
    '## Sub-features',
    '## How a user reaches it',
    '## How to drive it',
    '```text',
    '## Journey',
    '# steep',
    '```',
    '## Gotchas',
  ].join('\n');

  expect(checkFeatureFile(text, 'brew')).toStrictEqual([]);
});

test.each([
  ['two spaces', '  ## Notes'],
  ['three spaces', '   ## Notes'],
])('it reports an extra section whose heading stands after %s', (_case, heading) => {
  const text = [
    '# brew',
    '',
    'A cook brews a pot of tea.',
    '',
    '## Sub-features',
    '## How a user reaches it',
    '## How to drive it',
    '## Gotchas',
    heading,
  ].join('\n');

  expect(checkFeatureFile(text, 'brew')).toStrictEqual([
    { line: 9, problem: expect.stringContaining('A feature file has no `## Notes` section here.') },
  ]);
});

test('it reports a second title that stands after two spaces', () => {
  const text = [
    '# brew',
    '',
    'A cook brews a pot of tea.',
    '',
    '  # Pour',
    '## Sub-features',
    '## How a user reaches it',
    '## How to drive it',
    '## Gotchas',
  ].join('\n');

  expect(checkFeatureFile(text, 'brew')).toStrictEqual([
    {
      line: 5,
      problem: "The file has a second `#` title, `Pour`. Keep one title, the feature's name.",
    },
  ]);
});

test.each([
  ['a paragraph of two lines', ['A cook brews', 'a pot of tea.']],
  ['a paragraph over a line of dashes and pipes', ['A cook brews', '---|---']],
])('it takes %s as the opening paragraph', (_case, opening) => {
  const text = [
    '# brew',
    '',
    ...opening,
    '',
    '## Sub-features',
    '## How a user reaches it',
    '## How to drive it',
    '## Gotchas',
  ].join('\n');

  expect(checkFeatureFile(text, 'brew')).toStrictEqual([]);
});

test.each([
  ['spaces', ['  ```wringer', '  bun verify up', '  ```']],
  ['a list marker', ['- ```wringer', '  bun verify up', '  ```']],
  ['a block quote marker', ['> ```wringer', '> bun verify up', '> ```']],
])('it reports a wringer block whose fence stands after %s', (_case, block) => {
  const text = [
    '# brew',
    '',
    'A cook brews a pot of tea.',
    '',
    '## Sub-features',
    '## How a user reaches it',
    '## How to drive it',
    '',
    ...block,
    '',
    '## Gotchas',
  ].join('\n');

  expect(checkFeatureFile(text, 'brew')).toStrictEqual([
    {
      line: 9,
      problem: expect.stringContaining('Start its fence at the first column of the line'),
    },
  ]);
});
