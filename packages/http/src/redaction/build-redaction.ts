export interface RedactOptions {
  readonly headers: readonly string[];
  readonly query: readonly string[];
  readonly bodyPaths: readonly string[];
}

// The names the driver redacts beside those that hold a word for a secret, in lower case.
export interface Redaction {
  readonly headers: ReadonlySet<string>;
  readonly query: ReadonlySet<string>;
  readonly bodyPaths: readonly string[];
}

// Too plain to mark a secret anywhere but in a URL.
const defaultQuery = ['key', 'code'] as const;

export function buildRedaction(options: RedactOptions): Redaction {
  return {
    headers: new Set(options.headers.map((name) => name.toLowerCase())),
    query: new Set([...defaultQuery, ...options.query.map((name) => name.toLowerCase())]),
    bodyPaths: options.bodyPaths,
  };
}
