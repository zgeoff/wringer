import { expect, test } from 'bun:test';
import { constants, zstdCompressSync } from 'node:zlib';
import { parseZstdFrames } from './parse-zstd-frames.ts';

test.each([
  { name: 'an empty frame', frame: zstdCompressSync('') },
  { name: 'a short text', frame: zstdCompressSync('mug') },
  { name: 'a run of one letter', frame: zstdCompressSync('m'.repeat(300)) },
  { name: 'several blocks', frame: zstdCompressSync('blue mug,'.repeat(40_000)) },
  {
    name: 'a checksum',
    frame: zstdCompressSync('blue mug', { params: { [constants.ZSTD_c_checksumFlag]: 1 } }),
  },
  {
    name: 'no content size',
    frame: zstdCompressSync('blue mug', { params: { [constants.ZSTD_c_contentSizeFlag]: 0 } }),
  },
])('it finds the end of a frame with $name', (row) => {
  const next = zstdCompressSync('next');

  expect(parseZstdFrames(Buffer.concat([row.frame, next]))).toStrictEqual([row.frame, next]);
});

test('it leaves out a frame that holds no data', () => {
  const skippable = Buffer.from([0x5a, 0x2a, 0x4d, 0x18, 3, 0, 0, 0, 1, 2, 3]);
  const frame = zstdCompressSync('mug');

  expect(parseZstdFrames(Buffer.concat([skippable, frame]))).toStrictEqual([frame]);
});

test.each([
  { name: 'nothing', body: Buffer.alloc(0) },
  { name: 'a magic number alone', body: zstdCompressSync('mug').subarray(0, 4) },
  { name: 'a frame cut in its header', body: zstdCompressSync('mug').subarray(0, 5) },
  { name: 'a frame cut in its last block', body: zstdCompressSync('mug').subarray(0, -1) },
  {
    name: 'a frame cut in its checksum',
    body: zstdCompressSync('mug', { params: { [constants.ZSTD_c_checksumFlag]: 1 } }).subarray(
      0,
      -1,
    ),
  },
  { name: 'a cut skippable frame', body: Buffer.from([0x50, 0x2a, 0x4d, 0x18, 3, 0, 0, 0, 1]) },
  { name: 'a skippable frame with no length', body: Buffer.from([0x50, 0x2a, 0x4d, 0x18, 3]) },
  { name: 'a reserved block', body: Buffer.from([0x28, 0xb5, 0x2f, 0xfd, 32, 0, 7, 0, 0]) },
  { name: 'text', body: Buffer.from('plain text') },
])('it returns null for $name', (row) => {
  expect(parseZstdFrames(row.body)).toBeNull();
});
