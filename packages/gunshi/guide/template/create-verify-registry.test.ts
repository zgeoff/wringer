import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { readTemplateHash } from '../../src/lint-command/read-template-hash.ts';
import { resolveLintFindings } from '../../src/lint-command/resolve-lint-findings.ts';
import { createVerifyRegistry } from './create-verify-registry.ts';

test('it pairs with a verify skill whose feature files match and whose template hash is current', async () => {
  const skillPath = '.claude/skills/verify/SKILL.md';
  const featurePath = '.claude/skills/verify/references/feature-add-item.md';
  const featuresPath = '.claude/skills/verify/references/features.md';

  const [skill, feature, features] = await Promise.all([
    Bun.file(join(import.meta.dir, 'verify', 'SKILL.md')).text(),
    Bun.file(join(import.meta.dir, 'verify', 'references', 'feature-add-item.md')).text(),
    Bun.file(join(import.meta.dir, 'verify', 'references', 'features.md')).text(),
  ]);

  const result = await resolveLintFindings({
    wringer: createVerifyRegistry(),
    skillPath,
    skillFiles: [
      { path: skillPath, text: skill },
      { path: featurePath, text: feature },
      { path: featuresPath, text: features },
    ],
    templateHash: await readTemplateHash(),
  });

  expect(result).toStrictEqual({ failures: [], warnings: [] });
});
