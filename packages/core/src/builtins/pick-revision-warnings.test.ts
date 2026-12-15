import { expect, test } from 'bun:test';
import { pickRevisionWarnings } from './pick-revision-warnings.ts';

test('it gives no warning while the deployment runs the commit of attach and of the head', () => {
  const warnings = pickRevisionWarnings({
    targetName: 'preview',
    deployed: { ok: true, commit: 'a'.repeat(40) },
    runRevision: 'a'.repeat(40),
    head: 'a'.repeat(40),
  });

  expect(warnings).toStrictEqual([]);
});

test.each([
  {
    name: 'the read failed',
    deployed: {
      ok: false,
      message: 'The revision of preview could not be read.',
      hint: 'Check it.',
    },
    runRevision: 'a'.repeat(40),
    head: 'a'.repeat(40),
    messages: ['The revision of preview could not be read.'],
  },
  {
    name: 'the deployment changed since attach',
    deployed: { ok: true, commit: 'b'.repeat(40) },
    runRevision: 'a'.repeat(40),
    head: 'b'.repeat(40),
    messages: [
      'The deployment changed during the check: it ran commit aaaaaaa at `attach`, and runs bbbbbbb now.',
    ],
  },
  {
    name: 'attach read no revision',
    deployed: { ok: true, commit: 'b'.repeat(40) },
    runRevision: null,
    head: 'b'.repeat(40),
    messages: ['The deployment runs commit bbbbbbb, and `attach` read no revision for this run.'],
  },
  {
    name: 'the deployment runs another commit than the head',
    deployed: { ok: true, commit: 'a'.repeat(40) },
    runRevision: 'a'.repeat(40),
    head: 'c'.repeat(40),
    messages: ['The deployment runs commit aaaaaaa, and the worktree is at ccccccc.'],
  },
  {
    name: 'the deployment changed and runs another commit than the head',
    deployed: { ok: true, commit: 'b'.repeat(40) },
    runRevision: 'a'.repeat(40),
    head: 'c'.repeat(40),
    messages: [
      'The deployment changed during the check: it ran commit aaaaaaa at `attach`, and runs bbbbbbb now.',
      'The deployment runs commit bbbbbbb, and the worktree is at ccccccc.',
    ],
  },
] as const)('it warns with revision-differs when $name', (row) => {
  const warnings = pickRevisionWarnings({
    targetName: 'preview',
    deployed: row.deployed,
    runRevision: row.runRevision,
    head: row.head,
  });

  expect(warnings.map((warning) => [warning.code, warning.message])).toStrictEqual(
    row.messages.map((message) => ['revision-differs', message]),
  );
});
