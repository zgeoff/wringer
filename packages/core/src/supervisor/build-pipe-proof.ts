import { createHmac } from 'node:crypto';

// What a supervisor with the key answers to a caller's challenge.
export function buildPipeProof(key: string, challenge: string): string {
  return createHmac('sha256', key).update(challenge).digest('hex');
}
