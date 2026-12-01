// The text `--get` prints: a string as it is, a number or a boolean as its text, and any other
// value as its JSON.
export function formatDataValue(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }

  return JSON.stringify(value);
}
