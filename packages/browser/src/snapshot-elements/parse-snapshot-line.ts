export interface SnapshotLine {
  // The role with its name and attributes, such as `button "Place order" [ref=e5]`, or `text`, or a
  // property such as `/url`. The name keeps its JSON escapes.
  readonly key: string;

  // The element's name, without its quotes and escapes, or an empty string.
  readonly name: string;

  // The text after the key, without its quotes and escapes, or an empty string.
  readonly value: string;
}

const quotedItem = /^\s*- '(?<key>(?:[^']|'')*)'(?::(?: (?<value>.*))?)?$/u;
const plainItem = /^\s*- (?<key>.*?)(?::(?: (?<value>.*))?)?$/u;
const quotedName = /^[a-z]+ (?<name>"(?:[^"\\]|\\.)*")/u;

// Reads one line of the snapshot that Playwright's `ai` mode prints. The snapshot is YAML: a key
// that holds YAML-sensitive text, such as `: `, is single-quoted, with each `'` inside it doubled,
// and such a value is double-quoted with backslash escapes.
export function parseSnapshotLine(line: string): SnapshotLine {
  const quoted = quotedItem.exec(line)?.groups;
  const groups = quoted ?? plainItem.exec(line)?.groups;
  const text = groups?.['key'] ?? '';
  const key = quoted === undefined ? text : text.replaceAll("''", "'");

  return {
    key,
    name: parseQuotedText(quotedName.exec(key)?.groups?.['name'] ?? ''),
    value: parseQuotedText(groups?.['value'] ?? ''),
  };
}

const yamlEscape = /\\(?:x(?<hex>[\da-f]{2})|.)/giu;

// YAML's `\xNN` escape is the one JSON lacks.
function parseQuotedText(text: string): string {
  if (!text.startsWith('"')) {
    return text;
  }

  const json = text.replaceAll(yamlEscape, (escape, hex: string | undefined) =>
    hex === undefined ? escape : `\\u00${hex}`,
  );

  try {
    const parsed: unknown = JSON.parse(json);

    return typeof parsed === 'string' ? parsed : text;
  } catch {
    return text;
  }
}
