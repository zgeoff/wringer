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
import { parseZstdFrames } from './parse-zstd-frames.ts';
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
  addAbortSignal(signal, decoder);

  decoder.end(body);

  const decoded = await buffer(decoder);

  // The decoder stops at the end of the compressed data, and ignores what follows it.
  if (decoder.bytesWritten !== body.length) {
    throw new Error('extra bytes follow its end');
  }

  return decoded;
}

// Servers send both forms under the one name. The low half of a zlib header's first byte is 8, which
// no raw deflate encoder starts a stream with.
function hasZlibHeader(body: Buffer): boolean {
  return ((body[0] ?? 0) & 15) === 8;
}

// Each frame gets its own decoder, because the one in Bun 1.3 stops after the first frame.
async function decodeZstd(body: Buffer, signal: AbortSignal): Promise<Buffer> {
  const frames = parseZstdFrames(body);

  if (frames === null) {
    throw new Error('it does not end where a frame ends');
  }

  const chunks: Buffer[] = [];

  for (const frame of frames) {
    const chunk = await runDecoder(createZstdDecompress(), frame, signal);

    chunks.push(chunk);
  }

  return Buffer.concat(chunks);
}
