import { expect, test } from 'bun:test';
import { readFile, readdir } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { runProcess } from '@wringer/core';
import { guideFolder, readGuide } from './read-guide.ts';
import { collectListItems } from './test-utils/collect-list-items.ts';

// These tests read the guide this package ships, so a topic that loses its title or summary fails
// here, before it reaches a release.
test('it gives every shipped topic a title line and a summary', async () => {
  const guide = await readGuide();

  expect(guide.topics.length).toBeGreaterThan(0);
  expect(guide.topics.map((topic) => topic.text.startsWith('# '))).toSatisfyAll(Boolean);
  expect(guide.topics.map((topic) => topic.summary)).toSatisfyAll((summary) => summary !== '');
});

test('it reads the version of the package that holds the guide', async () => {
  const guide = await readGuide();
  const manifestText = await readFile(join(guideFolder, '..', 'package.json'), 'utf8');

  const manifest: unknown = JSON.parse(manifestText);

  expect(manifest).toMatchObject({ version: guide.version });
});

test('it names the absolute folder of the template in the template topic', async () => {
  const guide = await readGuide();

  const topic = guide.topics.find((candidate) => candidate.name === 'template');
  const folder = join(guideFolder, 'template');

  const files = await readdir(folder);

  expect({
    absolute: isAbsolute(folder),
    named: topic?.text.includes(folder),
    files,
  }).toStrictEqual({
    absolute: true,
    named: true,
    files: expect.arrayContaining(['verify.ts', 'create-verify-registry.ts', 'verify']),
  });
});

test('it packs the guide and no test file', async () => {
  const result = await runProcess({
    argv: ['bun', 'pm', 'pack', '--dry-run'],
    cwd: join(guideFolder, '..'),
  });

  const packed = result.stdout
    .split('\n')
    .flatMap((line) => /^packed \S+ (?<path>.+)$/u.exec(line)?.groups?.['path'] ?? []);

  expect({
    guide: packed.some((path) => path.startsWith('guide/')),
    tests: packed.filter((path) => path.endsWith('.test.ts')),
  }).toStrictEqual({ guide: true, tests: [] });
});

test('it ships a skill template with six rules of proof and four rules for a map', async () => {
  const skill = await readFile(join(guideFolder, 'template', 'verify', 'SKILL.md'), 'utf8');

  const proof = skill.split('\n## What counts as proof\n')[1]?.split('\n## ')[0] ?? '';
  const map = skill.split('\n## Keep the map true\n')[1]?.split('\n## ')[0] ?? '';

  expect({ proof: collectListItems(proof), map: collectListItems(map) }).toStrictEqual({
    proof: [
      expect.stringMatching(/^Drive the path a user takes\./u),
      expect.stringMatching(/^Run `use --feature` before you drive a feature,/u),
      expect.stringMatching(/^Run `doctor` before you drive,/u),
      expect.stringMatching(/^Cover each way in,/u),
      expect.stringMatching(/^Check an effect beyond the page,/u),
      expect.stringMatching(/^When a path can't be reached,/u),
    ],
    map: [
      expect.stringMatching(/^When a map disagrees with the app,/u),
      expect.stringMatching(/^When a change adds or changes behaviour,/u),
      expect.stringMatching(/^Keep a map at the level of behaviour,/u),
      expect.stringMatching(/^Split a file when one of its sections/u),
    ],
  });
});

test.each(['create', 'maintain', 'fresh-subagent-brief'])(
  'it gives each rule of proof and each rule for a map of the skill template in the same words in the %s topic',
  async (name) => {
    const guide = await readGuide();
    const skill = await readFile(join(guideFolder, 'template', 'verify', 'SKILL.md'), 'utf8');

    const rules = collectListItems(
      skill.split('\n## What counts as proof\n')[1]?.split('\n## Read the envelope\n')[0] ?? '',
    );

    const topic = guide.topics.find((candidate) => candidate.name === name);

    expect(collectListItems(topic?.text ?? '')).toIncludeAllMembers(rules);
  },
);

test('it tells a reader of the maintain topic to fix a registry that cannot load before the first command that loads it', async () => {
  const guide = await readGuide();

  const maintain = guide.topics.find((topic) => topic.name === 'maintain')?.text ?? '';
  const steps = (maintain.split('\n## Upgrade the template\n')[1] ?? '').replaceAll(/\s+/gu, ' ');

  expect({
    registry: steps.indexOf('"Upgrade a registry from an older version"'),
    template: steps.indexOf('`bun verify guide template`'),
  }).toStrictEqual({
    registry: expect.toBeWithin(0, steps.indexOf('`bun verify guide template`')),
    template: expect.toBePositive(),
  });
});
