import { readFile } from 'node:fs/promises';
import { pipeAddressSchema } from './pipe-address-schema.ts';

export interface SupervisorAddress {
  // What to connect to: the socket's own path, or the name of a Windows pipe.
  readonly path: string;

  // The key the supervisor must prove it knows, on a pipe.
  readonly pipeKey: string | null;
}

export async function readSupervisorAddress(
  socket: string,
  platform = process.platform,
): Promise<SupervisorAddress> {
  if (platform !== 'win32') {
    return { path: socket, pipeKey: null };
  }

  const text = await readFile(socket, 'utf8');

  const address = pipeAddressSchema.parse(JSON.parse(text));

  return { path: address.pipe, pipeKey: address.key };
}
