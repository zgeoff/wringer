// A JSON string, and the colon that makes it a key.
const stringPattern = /"[^"\\]*(?:\\.[^"\\]*)*"(?<colon>\s*:)?/gsu;

// Whether an object in the JSON text holds a key twice. The parsed value keeps only the last one, so
// the text can show a value that the parsed one doesn't hold.
export function hasRepeatedKey(text: string, parsed: unknown): boolean {
  const keys = [...text.matchAll(stringPattern)].filter(
    (match) => match.groups?.['colon'] !== undefined,
  );

  return keys.length !== countKeys(parsed);
}

function countKeys(value: unknown): number {
  if (typeof value !== 'object' || value === null) {
    return 0;
  }

  const items: unknown[] = Object.values(value);
  const own = Array.isArray(value) ? 0 : items.length;

  return items.reduce<number>((total, item) => total + countKeys(item), own);
}
