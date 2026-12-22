import type { Redaction } from './build-redaction.ts';
import { isSecretName } from './is-secret-name.ts';

export interface RedactedSecret {
  readonly name: string;
  readonly value: string;
}

export interface URLRedaction {
  readonly text: string;
  readonly secrets: readonly RedactedSecret[];
}

// Replaces the value of each redacted parameter in the query and the fragment of a URL or a path,
// and in a URL that another parameter holds. It keeps every other character as it was: a
// `URLSearchParams` rewrite would encode the placeholder's brackets.
export function redactURLParams(text: string, redaction: Redaction): URLRedaction {
  return redactParamsAt(text, redaction, 0);
}

function redactParamsAt(text: string, redaction: Redaction, depth: number): URLRedaction {
  const hash = text.indexOf('#');
  const beforeHash = hash === -1 ? text : text.slice(0, hash);
  const mark = beforeHash.indexOf('?');
  const secrets: RedactedSecret[] = [];

  const redactPairs = (pairs: string): string =>
    pairs
      .split('&')
      .map((pair) => redactPair(pair, { redaction, secrets, depth }))
      .join('&');

  const query =
    mark === -1
      ? beforeHash
      : `${beforeHash.slice(0, mark + 1)}${redactPairs(beforeHash.slice(mark + 1))}`;

  const fragment = hash === -1 ? '' : `#${redactPairs(text.slice(hash + 1))}`;

  return { text: `${query}${fragment}`, secrets };
}

interface PairContext {
  readonly redaction: Redaction;
  readonly secrets: RedactedSecret[];

  // How many URLs hold this one as a parameter.
  readonly depth: number;
}

// A URL nested deeper than this loses its whole value, so a hostile one can't exhaust the stack.
const maxDepth = 5;

// A single-page app puts a route before the parameters of its fragment, such as `#/callback?token=`.
const routePattern = /^.*[?#]/su;

function redactPair(pair: string, context: PairContext): string {
  const equals = pair.indexOf('=');

  if (equals === -1) {
    return pair;
  }

  const name = decodeQueryText(pair.slice(0, equals).replace(routePattern, '')).toLowerCase();
  const raw = pair.slice(equals + 1);

  if (raw === '') {
    return pair;
  }

  const value = decodeQueryText(raw);

  if (!context.redaction.query.has(name) && !isSecretName(name)) {
    if (!/[?#]/u.test(value)) {
      return pair;
    }

    if (context.depth === maxDepth) {
      context.secrets.push(...collectFlatSecrets(value, context.redaction));

      return `${pair.slice(0, equals + 1)}[redacted:http.query]`;
    }

    const nested = redactParamsAt(value, context.redaction, context.depth + 1);

    context.secrets.push(...nested.secrets);

    if (nested.text === value) {
      return pair;
    }

    const shown = raw === value ? nested.text : encodeAroundPlaceholders(nested.text);

    return `${pair.slice(0, equals + 1)}${shown}`;
  }

  const placeholderName = `http.query.${name.replaceAll(/[^\w.-]/gu, '-')}`;

  for (const form of new Set([value, raw])) {
    context.secrets.push({ name: placeholderName, value: form });
  }

  return `${pair.slice(0, equals + 1)}[redacted:${placeholderName}]`;
}

// A bad escape decodes to a replacement character, so it hides no parameter.
function decodeQueryText(text: string): string {
  return text
    .replaceAll('+', ' ')
    .replaceAll(/(?:%[0-9a-f]{2})+/giu, (escapes) =>
      Buffer.from(escapes.replaceAll('%', ''), 'hex').toString('utf8'),
    );
}

// The secrets of a URL nested too deep to walk, read without its structure.
function collectFlatSecrets(value: string, redaction: Redaction): RedactedSecret[] {
  return value.split(/[?#&]/u).flatMap((pair) => {
    const equals = pair.indexOf('=');
    const name = decodeQueryText(pair.slice(0, Math.max(0, equals))).toLowerCase();

    return redaction.query.has(name) || isSecretName(name)
      ? [{ name: 'http.query', value: decodeQueryText(pair.slice(equals + 1)) }]
      : [];
  });
}

// A nested URL that was encoded stays one parameter of its parent.
function encodeAroundPlaceholders(text: string): string {
  return text
    .split(/(?<placeholder>\[redacted:[\w.-]+\])/u)
    .map((part, index) => (index % 2 === 1 ? part : encodeURIComponent(part)))
    .join('');
}
