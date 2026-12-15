import { expect, test } from 'bun:test';
import { pickSectionEvidence } from './pick-section-evidence.ts';
import type { SectionEvidenceFacts } from './pick-section-evidence.ts';

function setupTest() {
  const at = '2026-11-04T10:00:00.000Z';

  const buildFacts = (overrides: Partial<SectionEvidenceFacts>): SectionEvidenceFacts => ({
    verdict: {
      feature: 'checkout',
      checked: 'Paid for a cart of two items.',
      notReached: null,
      commit: 'b'.repeat(40),
      dirty: false,
      branch: 'pay-by-card',
      deployedRevision: null,
      covers: { from: 1, to: 4 },
      run: 'r1',
      at,
      target: { name: 'preview', evidence: 'upload' },
      evidence: [],
      warnings: [],
    },
    targetEvidence: 'upload',
    hasRunLog: true,
    isUploadAllowed: true,
    ...overrides,
  });

  return { buildFacts };
}

test('it uploads when the verdict, the target and the flag allow it', () => {
  const ctx = setupTest();

  expect(pickSectionEvidence(ctx.buildFacts({}))).toBe('upload');
});

test('it names no-upload-flag when only the flag forbids it', () => {
  const ctx = setupTest();

  expect(pickSectionEvidence(ctx.buildFacts({ isUploadAllowed: false }))).toBe('no-upload-flag');
});

test('it names recorded-local when the verdict kept evidence local', () => {
  const ctx = setupTest();
  const facts = ctx.buildFacts({});

  const local = {
    ...facts,
    verdict: { ...facts.verdict, target: { name: 'preview', evidence: 'local' as const } },
  };

  expect(pickSectionEvidence(local)).toBe('recorded-local');
});

test('it names target-gone when the registry lost the target', () => {
  const ctx = setupTest();

  expect(pickSectionEvidence(ctx.buildFacts({ targetEvidence: null }))).toBe('target-gone');
});

test('it names target-local when the target now keeps evidence local', () => {
  const ctx = setupTest();

  expect(pickSectionEvidence(ctx.buildFacts({ targetEvidence: 'local' }))).toBe('target-local');
});

test('it names run-log-missing before any other cause', () => {
  const ctx = setupTest();
  const facts = ctx.buildFacts({ hasRunLog: false, targetEvidence: null, isUploadAllowed: false });

  expect(pickSectionEvidence(facts)).toBe('run-log-missing');
});
