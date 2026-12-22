import { addAbortSignal } from 'node:stream';
import type { Transform } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import {
  createBrotliDecompress,
  createGunzip,
  createInflate,
  createInflateRaw,
  createZstdDecompress,
} from 'node:zlib';
import { hasWholeZstdFrames } from './has-whole-zstd-frames.ts';
import type { BodyEncoding } from './types.ts';

const decoders: Record<BodyEncoding, (body: Buffer, signal: AbortSignal) => Promise<Buffer>> = {
  br: (body, signal) => runDecoder(createBrotliDecompress(), body, signal),
  deflate: (body, signal) => {
    const decoder = hasZlibHeader(body) ? createInflate() : createInflateRaw();

    return runDecoder(decoder, body, signal);
  },
  gzip: (body, signal) => runDecoder(createGunzip(), body, signal),
  zstd: decodeZstd,
};

// Undoes the encodings of a whole body, last one first. It throws on a body that is cut short or
// damaged, or that has bytes after its end, and on the abort, which ends the decoder.
export async function decodeBody(
  body: Buffer,
  encodings: readonly BodyEncoding[],
  signal: AbortSignal,
): Promise<Buffer> {
  let decoded = body;

  for (const encoding of encodings.toReversed()) {
    try {
      decoded = await decoders[encoding](decoded, signal);
    } catch (error) {
      signal.throwIfAborted();

      const reason = error instanceof Error ? error.message : String(error);

      throw new Error(
        `the compressed body was cut short or damaged, or has extra bytes after its end (${encoding}: ${reason})`,
        { cause: error },
      );
    }
  }

  return decoded;
}

type Decoder = Transform & { readonly bytesWritten: number };

async function runDecoder(decoder: Decoder, body: Buffer, signal: AbortSignal): Promise<Buffer> {
  const decoded = await readDecoded(decoder, body, signal);

  // The decoder stops at the end of the compressed data, and ignores what follows it.
  if (decoder.bytesWritten !== body.length) {
    throw new Error('extra bytes follow its end');
  }

  return decoded;
}

function readDecoded(decoder: Decoder, body: Buffer, signal: AbortSignal): Promise<Buffer> {
  addAbortSignal(signal, decoder);

  decoder.end(body);

  return buffer(decoder);
}

// Servers send both forms under the one name. A raw stream can also start with a byte whose low half
// is 8, so this checks both bytes of the zlib header, and that its window size, the high half of the
// first byte, is one that zlib allows (RFC 1950, section 2.2).
function hasZlibHeader(body: Buffer): boolean {
  const [first = 0, second = 0] = body;

  return (first & 15) === 8 && first >> 4 <= 7 && (first * 256 + second) % 31 === 0;
}

// One decoder reads every frame, except in Bun 1.3, where it stops after each one. A decoder per
// frame takes seconds on a body of a few thousand frames.
async function decodeZstd(body: Buffer, signal: AbortSignal): Promise<Buffer> {
  if (!hasWholeZstdFrames(body)) {
    throw new Error('it does not end where a frame ends');
  }

  const chunks: Buffer[] = [];
  let rest = body;

  while (rest.length > 0) {
    const decoder = createZstdDecompress();

    const chunk = await readDecoded(decoder, rest, signal);

    chunks.push(chunk);

    rest = rest.subarray(decoder.bytesWritten);
  }

  return Buffer.concat(chunks);
}
