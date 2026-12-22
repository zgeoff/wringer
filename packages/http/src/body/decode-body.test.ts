import { expect, test } from 'bun:test';
import { brotliCompressSync, deflateRawSync, gzipSync, zstdCompressSync } from 'node:zlib';
import { bodyEncoders } from '../test-utils/body-encoders.ts';
import { decodeBody } from './decode-body.ts';

function setupTest() {
  return {
    controller: new AbortController(),
    signal: new AbortController().signal,

    // Text that compresses to several kilobytes, so a cut lands inside the data.
    text: Array.from({ length: 3000 }, (_, index) => `mug-${(index * 7919) % 10_007}`).join(','),
  };
}

test.each(bodyEncoders)('it decodes a sound $name body', async (row) => {
  const ctx = setupTest();

  const decoded = await decodeBody(row.encode(ctx.text), [row.encoding], ctx.signal);

  expect(decoded.toString()).toBe(ctx.text);
});

test.each(bodyEncoders)('it decodes a $name body that holds no text', async (row) => {
  const ctx = setupTest();

  const decoded = await decodeBody(row.encode(''), [row.encoding], ctx.signal);

  expect(decoded.toString()).toBe('');
});

test.each(
  bodyEncoders.flatMap((encoder) => [
    { ...encoder, cut: 'half of', end: (length: number) => length / 2 },
    { ...encoder, cut: 'all but the last byte of', end: (length: number) => length - 1 },
    { ...encoder, cut: 'the first byte of', end: () => 1 },
    { ...encoder, cut: 'nothing of', end: () => 0 },
  ]),
)('it refuses $cut a $name body', async (row) => {
  const ctx = setupTest();
  const encoded = row.encode(ctx.text);
  const cut = encoded.subarray(0, row.end(encoded.length));

  await expect(decodeBody(cut, [row.encoding], ctx.signal)).rejects.toThrow(
    `the compressed body was cut short or damaged, or has extra bytes after its end (${row.encoding}: `,
  );
});

test.each(
  bodyEncoders.flatMap((encoder) => [
    { ...encoder, extra: 'one letter', bytes: Buffer.from('j') },
    { ...encoder, extra: 'a word', bytes: Buffer.from('junk') },
    { ...encoder, extra: 'zeros', bytes: Buffer.alloc(9) },
    {
      ...encoder,
      extra: 'the start of a second body',
      bytes: encoder.encode('mug').subarray(0, 2),
    },
  ]),
)('it refuses $extra after the end of a $name body', async (row) => {
  const ctx = setupTest();
  const encoded = Buffer.concat([row.encode(ctx.text), row.bytes]);

  await expect(decodeBody(encoded, [row.encoding], ctx.signal)).rejects.toThrow(
    `the compressed body was cut short or damaged, or has extra bytes after its end (${row.encoding}: `,
  );
});

test.each(bodyEncoders)('it refuses plain text sent as a $name body', async (row) => {
  const ctx = setupTest();

  await expect(decodeBody(Buffer.from('plain text'), [row.encoding], ctx.signal)).rejects.toThrow(
    'the compressed body was cut short or damaged',
  );
});

test.each([
  { encoding: 'gzip', first: gzipSync('blue '), second: gzipSync('mug') },
  { encoding: 'zstd', first: zstdCompressSync('blue '), second: zstdCompressSync('mug') },
] as const)('it decodes a $encoding body made of two parts', async (row) => {
  const ctx = setupTest();
  const encoded = Buffer.concat([row.first, row.second]);

  const decoded = await decodeBody(encoded, [row.encoding], ctx.signal);

  expect(decoded.toString()).toBe('blue mug');
});

test('it decodes a zstd body with a frame that holds no data between two parts', async () => {
  const ctx = setupTest();
  const skippable = Buffer.from([0x5a, 0x2a, 0x4d, 0x18, 3, 0, 0, 0, 1, 2, 3]);
  const encoded = Buffer.concat([zstdCompressSync('blue '), skippable, zstdCompressSync('mug')]);

  const decoded = await decodeBody(encoded, ['zstd'], ctx.signal);

  expect(decoded.toString()).toBe('blue mug');
});

test('it decodes a raw deflate body whose first byte looks like a zlib header', async () => {
  const ctx = setupTest();

  // A stored block whose padding bits are not zero: its header, both lengths, then its text.
  const stored = Buffer.concat([Buffer.from([0x08, 3, 0, 0xfc, 0xff]), Buffer.from('mug')]);
  const encoded = Buffer.concat([stored, deflateRawSync('')]);

  const decoded = await decodeBody(encoded, ['deflate'], ctx.signal);

  expect(decoded.toString()).toBe('mug');
});

test('it decodes a raw deflate body whose first byte asks for a window zlib does not allow', async () => {
  const ctx = setupTest();

  // A stored block whose first two bytes pass the zlib header's checksum: its header, both lengths,
  // then its text.
  const stored = Buffer.concat([Buffer.from([0x88, 0x1c, 0, 0xe3, 0xff]), Buffer.alloc(28, 'A')]);
  const encoded = Buffer.concat([stored, deflateRawSync('')]);

  const decoded = await decodeBody(encoded, ['deflate'], ctx.signal);

  expect(decoded.toString()).toBe('A'.repeat(28));
});

test('it undoes a list of encodings last one first', async () => {
  const ctx = setupTest();
  const encoded = zstdCompressSync(brotliCompressSync(gzipSync('blue mug')));

  const decoded = await decodeBody(encoded, ['gzip', 'br', 'zstd'], ctx.signal);

  expect(decoded.toString()).toBe('blue mug');
});

test('it refuses a body whose inner encoding is cut short', async () => {
  const ctx = setupTest();
  const encoded = brotliCompressSync(gzipSync('blue mug').subarray(0, -1));

  await expect(decodeBody(encoded, ['gzip', 'br'], ctx.signal)).rejects.toThrow(
    'the compressed body was cut short or damaged, or has extra bytes after its end (gzip: ',
  );
});

test.each(bodyEncoders)('it stops decoding a $name body on an abort', async (row) => {
  const ctx = setupTest();
  const decoding = decodeBody(row.encode(ctx.text), [row.encoding], ctx.controller.signal);

  ctx.controller.abort(new Error('the command ended'));

  await expect(decoding).rejects.toThrowWithMessage(Error, 'the command ended');
});
