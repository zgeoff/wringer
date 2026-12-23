import { expect, test } from 'bun:test';
import { buildPipeAddress, buildPipeProof, pipeAddressSchema } from './pipe-address.ts';

test('it names a pipe of this machine that the schema accepts', () => {
  const address = buildPipeAddress('3f0e6c1a-7b1d-4a53-9c55-0d8f2b6f4e11', 'shelf-key');

  expect(pipeAddressSchema.parse(address)).toStrictEqual({
    pipe: String.raw`\\.\pipe\wringer-3f0e6c1a-7b1d-4a53-9c55-0d8f2b6f4e11`,
    key: 'shelf-key',
  });
});

test('it refuses a pipe of another machine', () => {
  const pipe = String.raw`\\till-2\pipe\wringer-3f0e6c1a-7b1d-4a53-9c55-0d8f2b6f4e11`;

  expect(pipeAddressSchema.safeParse({ pipe, key: 'shelf-key' }).success).toBeFalse();
});

test.each([
  { name: 'another key', key: 'till-key', challenge: 'first' },
  { name: 'another challenge', key: 'shelf-key', challenge: 'second' },
])('it builds another proof for $name', (row) => {
  expect(buildPipeProof(row.key, row.challenge)).not.toBe(buildPipeProof('shelf-key', 'first'));
});
