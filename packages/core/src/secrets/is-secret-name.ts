import { hasSecretWord } from './has-secret-word.ts';

// Such as `token_type` and `x-ratelimit-remaining-tokens`.
const factPattern =
  /rate-?limit|(?:^|[^a-z])(?:type|status|count|limit|remaining|ttl|timeout|expir[a-z]*(?:[-_](?:in|at))?)$/iu;

// Whether a name says that its value is a secret, and not a fact about one.
export function isSecretName(name: string): boolean {
  return hasSecretWord(name) && !factPattern.test(name);
}
