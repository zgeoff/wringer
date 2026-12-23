import { hasSecretWord } from './has-secret-word.ts';

// Such as `token_type`, `tokenExpiresAt` and `x-ratelimit-remaining-tokens`.
const factPattern =
  /rate-?limit|(?:^|[^a-z])(?:type|status|count|limit|remaining|ttl|timeout|endpoint|servers|supported|expir[a-z]*(?:[-_](?:in|at))?)$/iu;

// Whether a name says that its value is a secret, and not a fact about one.
export function isSecretName(name: string): boolean {
  const snakeName = name.replaceAll(/(?<=[a-z\d])(?=[A-Z])/gu, '_');

  return hasSecretWord(name) && !factPattern.test(name) && !factPattern.test(snakeName);
}
