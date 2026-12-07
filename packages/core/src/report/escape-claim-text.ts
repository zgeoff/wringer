import type { SecretSet } from '../secrets/create-secret-set.ts';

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
};

// Text that someone other than wringer wrote, such as the agent's claim, as one line that shows
// word for word: HTML, a report marker, a code fence, Markdown marks and a mention all show as
// text. The secret set scrubs the raw value first, because an entity no longer matches a secret.
export function escapeClaimText(value: string, secrets: SecretSet): string {
  return secrets
    .scrubText(value)
    .replaceAll(/\s+/gu, ' ')
    .trim()
    .replaceAll(/[&<>"'`*_[\]~\\|@#]/gu, (char) => entities[char] ?? char);
}
