import { expect, test } from 'bun:test';
import { collectDataWarnings } from './collect-data-warnings.ts';

test('it returns the warnings of data that holds them', () => {
  const warnings = collectDataWarnings({
    skill: 'skill/SKILL.md',
    failures: [],
    warnings: [{ check: 'script', where: 'skill/references/feature-brew.md:12', problem: 'Long.' }],
  });

  expect(warnings).toStrictEqual([
    { check: 'script', where: 'skill/references/feature-brew.md:12', problem: 'Long.' },
  ]);
});

test.each([
  ['null', null],
  ['data with no warnings', { count: 3 }],
  ['data whose warnings have another shape', { warnings: ['Long.'] }],
])('it returns nothing for %s', (_case, data) => {
  expect(collectDataWarnings(data)).toStrictEqual([]);
});
