import {
  brotliCompressSync,
  deflateRawSync,
  deflateSync,
  gzipSync,
  zstdCompressSync,
} from 'node:zlib';

// Each compressed form a server may send: the form's name, its `content-encoding`, and its encoder.
export const bodyEncoders = [
  { name: 'gzip', encoding: 'gzip', encode: (text: string) => gzipSync(text) },
  { name: 'zlib deflate', encoding: 'deflate', encode: (text: string) => deflateSync(text) },
  { name: 'raw deflate', encoding: 'deflate', encode: (text: string) => deflateRawSync(text) },
  { name: 'br', encoding: 'br', encode: (text: string) => brotliCompressSync(text) },
  { name: 'zstd', encoding: 'zstd', encode: (text: string) => zstdCompressSync(text) },
] as const;
