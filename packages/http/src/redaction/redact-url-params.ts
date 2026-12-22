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
    if (context.depth === maxDepth) {
      return /[?#]/u.test(value) ? `${pair.slice(0, equals + 1)}[redacted:http.query]` : pair;
    }

    const nested = redactParamsAt(value, context.redaction, context.depth + 1);

    context.secrets.push(...nested.secrets);

    return nested.text === value ? pair : `${pair.slice(0, equals + 1)}${nested.text}`;
  }

  const placeholderName = `http.query.${name}`;

  for (const form of new Set([value, raw])) {
    context.secrets.push({ name: placeholderName, value: form });
  }

  return `${pair.slice(0, equals + 1)}[redacted:${placeholderName}]`;
}

function decodeQueryText(text: string): string {
  try {
    return decodeURIComponent(text.replaceAll('+', ' '));
  } catch {
    return text;
  }
}
