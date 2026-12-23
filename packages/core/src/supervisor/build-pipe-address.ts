import type { PipeAddress } from './pipe-address-schema.ts';

export function buildPipeAddress(id: string, key: string): PipeAddress {
  return { pipe: `\\\\.\\pipe\\wringer-${id}`, key };
}
