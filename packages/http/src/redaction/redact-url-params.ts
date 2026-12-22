import { isSecretName } from '@wringer/core';
import type { Redaction } from './build-redaction.ts';

export interface RedactedSecret {
  readonly name: string;
  readonly value: string;
}

export interface URLRedaction {
  readonly text: string;
  readonly secrets: readonly RedactedSecret[];
}

// Replaces the value of each redacted parameter in the path, the query and the fragment of a URL,
// and in a URL that another parameter holds. It keeps every other character as it was: a
// `URLSearchParams` rewrite would encode the placeholder's brackets.
export function redactURLParams(text: string, redaction: Redaction): URLRedaction {
  return redactParamsAt(text, redaction, 0);
}

function redactParamsAt(text: string, redaction: Redaction, depth: number): URLRedaction {
  const hash = text.indexOf('#');
  const beforeHash = hash === -1 ? text : text.slice(0, hash);
  const mark = beforeHash.indexOf('?');
  const path = mark === -1 ? beforeHash : beforeHash.slice(0, mark);
  const secrets: RedactedSecret[] = [];
  const context = { redaction, secrets, depth };

  const redactPairs = (pairs: string): string =>
    pairs
      .split('&')
      .map((pair) => redactPairList(pair, context))
      .join('&');

  // A path segment may hold parameters too, such as `/cart;jsessionid=…/items`.
  const shownPath = path.replaceAll(/(?<=;)[^/]+/gu, (pairs) => redactPairList(pairs, context));
  const query = mark === -1 ? '' : `?${redactPairs(beforeHash.slice(mark + 1))}`;
  const fragment = hash === -1 ? '' : `#${redactPairs(text.slice(hash + 1))}`;

  return { text: `${shownPath}${query}${fragment}`, secrets };
}

interface PairContext {
  readonly redaction: Redaction;
  readonly secrets: RedactedSecret[];

  // How many URLs hold this one as a parameter.
  readonly depth: number;
}

// Some servers also split parameters at `;`. A secret's own value may hold one, so everything after
// the name of the first secret goes.
function redactPairList(text: string, context: PairContext): string {
  const pairs = text.split(';');

  if (pairs.length === 1) {
    return redactPair(text, context);
  }

  // The added `;` finds a secret whose value starts with one, which leaves the pair with no value.
  const first = pairs.findIndex(
    (pair) => redactPair(`${pair};`, { ...context, secrets: [] }) !== `${pair};`,
  );

  return first === -1
    ? text
    : [...pairs.slice(0, first), redactPair(pairs.slice(first).join(';'), context)].join(';');
}

// A URL nested deeper than this loses its whole value, so a hostile one can't exhaust the stack.
const maxDepth = 5;

function redactPair(pair: string, context: PairContext): string {
  const equals = pair.indexOf('=');

  if (equals === -1) {
    return pair;
  }

  const name = getName(pair);
  const raw = pair.slice(equals + 1);

  if (raw === '') {
    return pair;
  }

  const value = decodeQueryText(raw);

  if (!isRedactedName(name, context.redaction)) {
    if (!/[?#;]/u.test(value)) {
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

  const placeholderName = `http.query.${name.toLowerCase().replaceAll(/[^\w.-]/gu, '-')}`;

  // The app may show the value without what a list of parameters or of URLs put after it.
  const [alone = ''] = value.split(/[;,]/u);

  for (const form of new Set([value, raw, alone])) {
    context.secrets.push({ name: placeholderName, value: form });
  }

  return `${pair.slice(0, equals + 1)}[redacted:${placeholderName}]`;
}

// A single-page app puts a route before the parameters of its fragment, such as `#/callback?token=`.
const routePattern = /^.*[?#]/su;

function getName(pair: string): string {
  const equals = pair.indexOf('=');

  return decodeQueryText(pair.slice(0, Math.max(0, equals)).replace(routePattern, ''));
}

// A bad escape decodes to a replacement character, so it hides no parameter.
function decodeQueryText(text: string): string {
  return text
    .replaceAll('+', ' ')
    .replaceAll(/(?:%[0-9a-f]{2})+/giu, (escapes) =>
      Buffer.from(escapes.replaceAll('%', ''), 'hex').toString('utf8'),
    );
}

function isRedactedName(name: string, redaction: Redaction): boolean {
  return redaction.query.has(name.toLowerCase()) || isSecretName(name);
}

// The secrets of a URL nested too deep to walk, read without its structure.
function collectFlatSecrets(value: string, redaction: Redaction): RedactedSecret[] {
  return value.split(/[?#&;]/u).flatMap((pair) => {
    const equals = pair.indexOf('=');

    return isRedactedName(getName(pair), redaction)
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
