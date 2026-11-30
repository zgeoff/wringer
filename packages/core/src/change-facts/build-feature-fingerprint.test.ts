import { expect, test } from 'bun:test';
import { buildFeatureFingerprint } from './build-feature-fingerprint.ts';

test('it gives a 40-character hex fingerprint', () => {
  const fingerprint = buildFeatureFingerprint(
    'f721d7bdfefeeadadca567c605fd135bccb79de9',
    [{ path: 'src/cart/add.ts', bytes: Buffer.from('100644 aa 0\tsrc/cart/add.ts') }],
    ['src/cart/**'],
  );

  expect(fingerprint).toMatch(/^[0-9a-f]{40}$/u);
});

test.each([
  {
    what: 'the patch ID',
    patchID: 'bf06fb110925b28681505838d3e143b7304d0ef4',
    object: 'aa',
    glob: 'src/cart/**',
    changed: true,
  },
  {
    what: 'the object of a file of its paths',
    patchID: 'f721d7bdfefeeadadca567c605fd135bccb79de9',
    object: 'bb',
    glob: 'src/cart/**',
    changed: true,
  },
  {
    what: 'the object of a file outside its paths',
    patchID: 'f721d7bdfefeeadadca567c605fd135bccb79de9',
    object: 'bb',
    glob: 'src/checkout/**',
    changed: false,
  },
])('it changes the fingerprint with $what: $changed', (row) => {
  const before = buildFeatureFingerprint(
    'f721d7bdfefeeadadca567c605fd135bccb79de9',
    [
      { path: 'src/checkout/pay.ts', bytes: Buffer.from('100644 cc 0\tsrc/checkout/pay.ts') },
      { path: 'src/cart/remove.ts', bytes: Buffer.from('100644 aa 0\tsrc/cart/remove.ts') },
    ],
    [row.glob],
  );

  const after = buildFeatureFingerprint(
    row.patchID,
    [
      { path: 'src/checkout/pay.ts', bytes: Buffer.from('100644 cc 0\tsrc/checkout/pay.ts') },
      {
        path: 'src/cart/remove.ts',
        bytes: Buffer.from(`100644 ${row.object} 0\tsrc/cart/remove.ts`),
      },
    ],
    [row.glob],
  );

  expect(after !== before).toBe(row.changed);
});
