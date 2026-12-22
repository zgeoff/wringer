const MAGIC_BYTES = 4;
const DATA_FRAME_MAGIC = 0xfd_2f_b5_28;

// The last hex digit of a skippable frame's magic number is free.
const SKIPPABLE_FRAME_MAGIC = 0x1_84_d2_a5;

// The frames of a zstd body that hold data, or null when the body is not a run of whole frames.
// The zstd stream of `node:zlib` ends without an error on a cut frame before Bun 1.5, and in 1.5 on
// a second frame cut in its first bytes. So this reads the frame lengths (RFC 8878, section 3.1).
export function parseZstdFrames(body: Buffer): readonly Buffer[] | null {
  const frames: Buffer[] = [];
  let start = 0;

  while (start < body.length) {
    const rest = new DataView(body.buffer, body.byteOffset + start, body.length - start);

    if (rest.byteLength < MAGIC_BYTES) {
      return null;
    }

    const magic = rest.getUint32(0, true);
    const isData = magic === DATA_FRAME_MAGIC;

    if (!isData && magic >>> 4 !== SKIPPABLE_FRAME_MAGIC) {
      return null;
    }

    const length = isData ? findDataFrameLength(rest) : findSkippableFrameLength(rest);

    if (length === null || length > rest.byteLength) {
      return null;
    }

    if (isData) {
      frames.push(body.subarray(start, start + length));
    }

    start += length;
  }

  return start === 0 ? null : frames;
}

const BLOCK_HEADER_BYTES = 3;
const CHECKSUM_BYTES = 4;
const RLE_BLOCK = 1;
const RESERVED_BLOCK = 3;

function findDataFrameLength(rest: DataView): number | null {
  if (rest.byteLength === MAGIC_BYTES) {
    return null;
  }

  const descriptor = rest.getUint8(MAGIC_BYTES);
  let offset = MAGIC_BYTES + countHeaderBytes(descriptor);

  while (offset + BLOCK_HEADER_BYTES <= rest.byteLength) {
    const header = rest.getUint16(offset, true) + rest.getUint8(offset + 2) * 0x1_00_00;
    const type = (header >> 1) & 3;

    if (type === RESERVED_BLOCK) {
      return null;
    }

    offset += BLOCK_HEADER_BYTES + (type === RLE_BLOCK ? 1 : header >> 3);

    const isLast = (header & 1) === 1;

    if (isLast) {
      const hasChecksum = (descriptor & 4) !== 0;

      return offset + (hasChecksum ? CHECKSUM_BYTES : 0);
    }
  }

  return null;
}

const DICTIONARY_ID_BYTES = [0, 1, 2, 4];
const CONTENT_SIZE_BYTES = [0, 2, 4, 8];

function countHeaderBytes(descriptor: number): number {
  const isSingleSegment = (descriptor & 32) !== 0;
  const contentSizeFlag = descriptor >> 6;

  // A single-segment frame has no window byte, and always gives its content size.
  const windowBytes = isSingleSegment ? 0 : 1;

  const contentSizeBytes =
    contentSizeFlag === 0 && isSingleSegment ? 1 : (CONTENT_SIZE_BYTES[contentSizeFlag] ?? 0);

  return 1 + windowBytes + (DICTIONARY_ID_BYTES[descriptor & 3] ?? 0) + contentSizeBytes;
}

const SKIPPABLE_HEADER_BYTES = 8;

function findSkippableFrameLength(rest: DataView): number | null {
  return rest.byteLength < SKIPPABLE_HEADER_BYTES
    ? null
    : SKIPPABLE_HEADER_BYTES + rest.getUint32(MAGIC_BYTES, true);
}
