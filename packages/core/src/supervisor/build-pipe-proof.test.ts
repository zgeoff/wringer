import { expect, test } from 'bun:test';
import { buildPipeProof } from './build-pipe-proof.ts';

test.each([
  { name: 'another key', key: 'till-key', challenge: 'first' },
  { name: 'another challenge', key: 'shelf-key', challenge: 'second' },
])('it builds another proof for $name', (row) => {
  expect(buildPipeProof(row.key, row.challenge)).not.toBe(buildPipeProof('shelf-key', 'first'));
});
