import { isSecretName } from '@wringer/core';
import type { Redaction } from './build-redaction.ts';
import { bodyPlaceholder } from './constants.ts';
import { hasRepeatedKey } from './has-repeated-key.ts';
import { isOrdinaryValue } from './is-ordinary-value.ts';
import { redactBodyPaths } from './redact-body-paths.ts';
import type { BodyRedaction } from './redact-body-paths.ts';
import { redactURLParams } from './redact-url-params.ts';
import type { RedactedSecret } from './redact-url-params.ts';

// Replaces what the configured body paths reach, then each value whose field is named for a secret,
// at any depth. A body that is no JSON comes as its text.
export function redactBody(body: unknown, redaction: Redaction): BodyRedaction {
  const paths = redactBodyPaths(body, redaction.bodyPaths);
  const secrets = [...paths.secrets];
  const value = redactValue(paths.value, { redaction, secrets, isInSecret: false });

  return {
    value,
    secrets,
    isChanged: paths.isChanged || JSON.stringify(value) !== JSON.stringify(paths.value),
  };
}

interface BodyContext {
  readonly redaction: Redaction;
  readonly secrets: RedactedSecret[];

  // Whether the object is the value of a field named for a secret, such as `session`.
  readonly isInSecret: boolean;
}

function redactValue(value: unknown, context: BodyContext): unknown {
  if (typeof value === 'string') {
    return redactText(value, context);
  }

  if (Array.isArray(value)) {
    return value.map((item: unknown) => redactValue(item, context));
  }

  if (typeof value !== 'object' || value === null) {
    return value;
  }

  const names = Object.entries(value);

  // A list of fields, such as `{ "name": "password", "value": "…" }`.
  const isSecretEntry = names.some(
    ([key, item]) => /^(?:name|key)$/iu.test(key) && typeof item === 'string' && isField(item),
  );

  return Object.fromEntries(
    names.map(([key, item]) => {
      const isSecret =
        isField(key) ||
        (isSecretEntry && /^value$/iu.test(key)) ||
        (context.isInSecret && /^(?:id|key|value)$/iu.test(key));

      return [
        key,
        isSecret
          ? redactField(key, item, context)
          : redactValue(item, { ...context, isInSecret: false }),
      ];
    }),
  );
}

const formPattern = /^[^\s=?#/:<>{}"]+=\S*$/u;

function redactText(text: string, context: BodyContext): string {
  if (/^\s*[{[]/u.test(text)) {
    const parsed = parseJSON(text);

    if (parsed !== undefined) {
      const value = redactValue(parsed, { ...context, isInSecret: false });
      const shown = JSON.stringify(value);

      return shown === JSON.stringify(parsed) && !hasRepeatedKey(text, parsed) ? text : shown;
    }
  }

  if (formPattern.test(text)) {
    return redactForm(text, context);
  }

  return redactURLWords(redactLooseFields(text, context), context);
}

function parseJSON(text: string): unknown {
  try {
    const parsed: unknown = JSON.parse(text);

    return parsed;
  } catch {
    return undefined;
  }
}

function redactForm(text: string, context: BodyContext): string {
  // A form has no fragment, so a raw `#` belongs to its value.
  const query = `?${text.replaceAll('#', '%23')}`;
  const redacted = redactURLParams(query, context.redaction);

  context.secrets.push(...redacted.secrets);

  return redacted.text === query ? text : redacted.text.slice(1);
}

function redactURLWords(text: string, context: BodyContext): string {
  return text.replaceAll(/[^\s"'<>]+/gu, (word) => {
    if (!word.includes('://') && !word.startsWith('/')) {
      return word;
    }

    const redacted = redactURLParams(word, context.redaction);

    context.secrets.push(...redacted.secrets);

    return redacted.text;
  });
}

// The string fields of JSON that doesn't parse whole: a body cut short, a line of a stream, or a
// script in a page.
const looseFieldPattern =
  /"(?<name>(?:[^"\\]|\\.){1,100})"(?<colon>\s*:\s*)"(?<value>[^"\\]*(?:\\.[^"\\]*)*)/gsu;

function redactLooseFields(text: string, context: BodyContext): string {
  return text.replaceAll(looseFieldPattern, (match, name: string, colon: string, value: string) => {
    if (!isField(readJSONText(name)) || value === '' || value === bodyPlaceholder) {
      return match;
    }

    context.secrets.push({ name: 'http.body', value: readJSONText(value) });

    return `"${name}"${colon}"${bodyPlaceholder}`;
  });
}

function isField(name: string): boolean {
  return isSecretName(name) || /cookie/iu.test(name);
}

// The text without its JSON escapes. A text cut inside an escape stays as it is.
function readJSONText(text: string): string {
  const parsed = parseJSON(`"${text}"`);

  return typeof parsed === 'string' ? parsed : text;
}

function redactField(name: string, value: unknown, context: BodyContext): unknown {
  if (Array.isArray(value)) {
    return value.map((item: unknown) => redactField(name, item, context));
  }

  if (typeof value === 'object' && value !== null) {
    return /(?:cookie|credential|passw|secret)[a-z]*$/iu.test(name)
      ? redactAll(value, context)
      : redactValue(value, { ...context, isInSecret: true });
  }

  // A number under a plural name is a count, such as `output_tokens`.
  const isSecret =
    (typeof value === 'string' && value !== '' && value !== bodyPlaceholder) ||
    (typeof value === 'number' && !/(?:session|token)s/iu.test(name));

  if (!isSecret) {
    return value;
  }

  const text = String(value);

  if (typeof value === 'string' || !isOrdinaryValue(text)) {
    context.secrets.push({ name: 'http.body', value: text });
  }

  return bodyPlaceholder;
}

// Every value of a map such as `cookies`, whose own field names say nothing.
function redactAll(value: unknown, context: BodyContext): unknown {
  if (Array.isArray(value)) {
    return value.map((item: unknown) => redactAll(item, context));
  }

  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, redactAll(item, context)]),
    );
  }

  if (
    (typeof value !== 'string' && typeof value !== 'number') ||
    value === '' ||
    value === bodyPlaceholder
  ) {
    return value;
  }

  const text = String(value);

  if (!isOrdinaryValue(text)) {
    context.secrets.push({ name: 'http.body', value: text });
  }

  return bodyPlaceholder;
}
