// The JSON of one line on the supervisor's socket. JSON leaves the line and paragraph separators
// raw, and node's line reader ends a line at each of them, so both are escaped.
export function formatSocketLine(value: unknown): string {
  return JSON.stringify(value)
    .replaceAll('\u{2028}', String.raw`\u2028`)
    .replaceAll('\u{2029}', String.raw`\u2029`);
}
