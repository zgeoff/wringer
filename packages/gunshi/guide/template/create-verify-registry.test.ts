import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { readTemplateHash } from '../../src/lint-command/read-template-hash.ts';
import { resolveLintFailures } from '../../src/resolve-lint-failures.ts';
import { createVerifyRegistry } from './create-verify-registry.ts';

test('it pairs with a verify skill whose journeys parse and whose template hash is current', async () => {
  const skillPath = '.claude/skills/verify/SKILL.md';
  const featurePath = '.claude/skills/verify/references/feature-add-item.md';
  const featuresPath = '.claude/skills/verify/references/features.md';

  const [skill, feature, features] = await Promise.all([
    Bun.file(join(import.meta.dir, 'verify', 'SKILL.md')).text(),
    Bun.file(join(import.meta.dir, 'verify', 'references', 'feature-add-item.md')).text(),
    Bun.file(join(import.meta.dir, 'verify', 'references', 'features.md')).text(),
  ]);

  const registry = createVerifyRegistry();
  const owned = [];

  for (const each of registry.features) {
    owned.push({ ...each, paths: [...each.paths, ...each.entries, ...each.extra] });
  }

  const result = await resolveLintFailures({
    wringer: { ...registry, features: owned },
    files: [
      'src/pages/pantry/index.tsx',
      'verify/journeys/add-item/checkout.md',
      'scripts/verify/verify.ts',
      'docs/overview.md',
      'src/items/add-item.test.ts',
      '.github/workflows/ci.yml',
      skillPath,
      featurePath,
      featuresPath,
    ],
    skillPath,
    registryFile: 'scripts/verify/create-verify-registry.ts',
    skillFiles: [
      { path: skillPath, text: skill },
      { path: featurePath, text: feature },
      { path: featuresPath, text: features },
    ],
    templateHash: await readTemplateHash(),
  });

  expect(result).toStrictEqual({ commands: 5, failures: [] });
});
