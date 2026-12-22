const secretPattern =
  /token|secret|passw|api[-_]?key|session|sessid|signature|credential|assertion|jwt|csrf|xsrf|(?:^|[^a-z])(?:auth|sid|sess)(?:$|[^a-z])/iu;

// Such as `token_type` and `x-ratelimit-remaining-tokens`.
const factPattern =
  /rate-?limit|(?:^|[^a-z])(?:type|status|count|limit|remaining|ttl|timeout|expir[a-z]*(?:[-_](?:in|at))?)$/iu;

// Whether the name of a cookie, a header or a URL parameter says that its value is a secret, and not
// a fact about one.
export function isSecretName(name: string): boolean {
  return secretPattern.test(name) && !factPattern.test(name);
}
