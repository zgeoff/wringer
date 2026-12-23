import { createHmac } from 'node:crypto';
import { z } from 'zod';

// Windows has no socket file, so the file at the socket's path names a pipe there. Any account can
// list the pipes, and open one of a freed name, so the caller also checks that the supervisor knows
// the key, which only an account that can read the run's folder can.
export const pipeAddressSchema = z.strictObject({
  pipe: z.string().regex(/^\\\\\.\\pipe\\wringer-[\da-f-]{36}$/u),
  key: z.string().min(1),
});

export type PipeAddress = z.infer<typeof pipeAddressSchema>;

export function buildPipeAddress(id: string, key: string): PipeAddress {
  return { pipe: `\\\\.\\pipe\\wringer-${id}`, key };
}

// What a supervisor with the key answers to a caller's challenge.
export function buildPipeProof(key: string, challenge: string): string {
  return createHmac('sha256', key).update(challenge).digest('hex');
}
