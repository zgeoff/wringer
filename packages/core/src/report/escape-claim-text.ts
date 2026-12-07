import type { SecretSet } from '../secrets/create-secret-set.ts';

// Text that someone other than wringer wrote, such as the agent's claim, with its line breaks and
// blank lines kept: HTML, a report marker, a code fence, Markdown marks and a mention all show as
// text. The secret set scrubs the raw value first, because an entity no longer matches a secret.
export function escapeClaimText(value: string, secrets: SecretSet): string {
  return secrets
    .scrubText(value)
    .trim()
    .split(/\r\n|[\n\r\u2028\u2029]/u)
    .map((line) => escapeLine(line.trimEnd()))
    .join('\n');
}

const entities: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '`': '&#96;',
  '*': '&#42;',
  _: '&#95;',
  '[': '&#91;',
  ']': '&#93;',
  '~': '&#126;',
  '\\': '&#92;',
  '|': '&#124;',
  '@': '&#64;',
  '#': '&#35;',
  '-': '&#45;',
  '+': '&#43;',
  '=': '&#61;',
  '.': '&#46;',
  ')': '&#41;',
};

// Markdown reads an indent of four spaces as a code block, and a line that opens with a dash, a
// plus, an equals sign or a number as a list or a heading, so each of those is written as an entity.
function escapeLine(line: string): string {
  const text = line.trimStart();

  const indent = line
    .slice(0, line.length - text.length)
    .replaceAll('\t', '    ')
    .replaceAll(/\s/gu, '&nbsp;');

  const escaped = text
    .replaceAll(/[&<>"'`*_[\]~\\|@#]/gu, (char) => entities[char] ?? char)
    .replace(/^[-+=]/u, (char) => entities[char] ?? char)
    .replace(
      /^(?<digits>\d+)(?<mark>[.)])/u,
      (_match, digits: string, mark: string) => `${digits}${entities[mark] ?? mark}`,
    );

  return `${indent}${escaped}`;
}
