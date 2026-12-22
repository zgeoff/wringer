import { hasSecretWord, isSecretName } from '@wringer/core';
import type { Redaction } from './build-redaction.ts';
import { isOrdinaryValue } from './is-ordinary-value.ts';
import { redactBody } from './redact-body.ts';
import { redactURLParams } from './redact-url-params.ts';
import type { RedactedSecret } from './redact-url-params.ts';

export interface ExchangeRequest {
  readonly method: string;
  readonly path: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly json?: unknown;
  readonly url: string;
}

interface ExchangeResponse {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
  readonly json: unknown;
}

export interface HttpExchange {
  readonly request: ExchangeRequest;
  readonly response: ExchangeResponse;
}

export interface RedactedRequest {
  readonly request: ExchangeRequest;
  readonly secrets: readonly RedactedSecret[];
}

export interface RedactedExchange {
  readonly request: ExchangeRequest;
  readonly response: ExchangeResponse;
  readonly secrets: readonly RedactedSecret[];
}

// Pure. The copy of one exchange that leaves the driver, and every value it replaced.
export function buildRedactedExchange(
  exchange: HttpExchange,
  redaction: Redaction,
): RedactedExchange {
  const request = buildRedactedRequest(exchange.request, redaction);
  const headers = redactHeaders(exchange.response.headers, redaction);
  const response = redactResponseBody(exchange.response, redaction);

  return {
    request: request.request,
    response: {
      status: exchange.response.status,
      headers: headers.headers,
      body: response.body,
      json: response.json,
    },
    secrets: [...request.secrets, ...headers.secrets, ...response.secrets],
  };
}

// The request half, which the driver needs before it sends anything: errors name its URL.
export function buildRedactedRequest(
  request: ExchangeRequest,
  redaction: Redaction,
): RedactedRequest {
  const path = redactURLParams(request.path, redaction);
  const url = redactURLParams(request.url, redaction);
  const headers = redactHeaders(request.headers, redaction);
  const json = redactBody(request.json, redaction);

  return {
    request: {
      method: request.method,
      path: path.text,
      headers: headers.headers,
      ...(request.json === undefined ? {} : { json: json.value }),
      url: url.text,
    },
    secrets: [...path.secrets, ...url.secrets, ...headers.secrets, ...json.secrets],
  };
}

interface HeaderRedaction {
  readonly headers: Record<string, string>;
  readonly secrets: RedactedSecret[];
}

function redactHeaders(
  headers: Readonly<Record<string, string>>,
  redaction: Redaction,
): HeaderRedaction {
  const result: HeaderRedaction = { headers: {}, secrets: [] };

  for (const [name, value] of Object.entries(headers)) {
    const lower = name.toLowerCase();

    if (lower === 'cookie' || lower === 'set-cookie') {
      result.headers[name] = redactCookies(lower, value, result.secrets);
    } else if (redaction.headers.has(lower) || hasSecretWord(name)) {
      const redacted = redactWhole(lower, value);

      result.headers[name] = redacted.text;

      if (redaction.headers.has(lower) || isSecretName(name) || !isOrdinaryValue(value)) {
        result.secrets.push(...redacted.secrets);
      }
    } else {
      result.headers[name] = redactURLs(lower, value, redaction, result.secrets);
    }
  }

  return result;
}

// A comma that starts a new cookie, not one inside an `Expires` date.
const setCookieSeparator = /,\s*(?=[^=;,\s]+=)/u;

// Each cookie keeps its name and loses its value; the attributes of a `set-cookie` stay.
function redactCookies(header: string, value: string, secrets: RedactedSecret[]): string {
  if (header === 'cookie') {
    return value
      .split(';')
      .map((pair) => redactCookiePair(pair, secrets))
      .join(';');
  }

  return value
    .split(setCookieSeparator)
    .map((cookie) => {
      const [pair = '', ...attributes] = cookie.split(';');

      return [redactCookiePair(pair, secrets), ...attributes].join(';');
    })
    .join(', ');
}

function redactCookiePair(pair: string, secrets: RedactedSecret[]): string {
  const equals = pair.indexOf('=');
  const name = pair.slice(0, equals).trim();

  if (equals < 1 || pair.slice(equals + 1).trim() === '') {
    return pair;
  }

  const value = pair.slice(equals + 1).trim();
  const unquoted = /^"(?<inner>.*)"$/u.exec(value)?.groups?.['inner'];

  // An ordinary value, such as `theme=dark`, is masked in the header only: as a secret of the run, it
  // would mask the same word in everything the app says.
  if (isSecretName(name) || !isOrdinaryValue(unquoted ?? value)) {
    // A server may echo the value without the quotes it was sent in.
    for (const form of new Set([
      value,
      ...(unquoted === undefined || unquoted === '' ? [] : [unquoted]),
    ])) {
      secrets.push({ name: `http.cookie.${name}`, value: form });
    }
  }

  return `${pair.slice(0, equals + 1)}[redacted:http.cookie.${name}]`;
}

interface HeaderValueRedaction {
  readonly text: string;
  readonly secrets: readonly RedactedSecret[];
}

const authSchemePattern = /^[A-Za-z][A-Za-z0-9-]*\s+(?<token>\S.*)$/u;

function redactWhole(name: string, value: string): HeaderValueRedaction {
  if (value === '') {
    return { text: value, secrets: [] };
  }

  const placeholderName = `http.header.${name}`;
  const secrets = [{ name: placeholderName, value }];
  const token = authSchemePattern.exec(value)?.groups?.['token'];

  if (token !== undefined && (name === 'authorization' || name === 'proxy-authorization')) {
    secrets.push({ name: placeholderName, value: token });
  }

  return { text: `[redacted:${placeholderName}]`, secrets };
}

// Where a header holds its URLs. A `refresh` header may quote its URL, and a `link` header holds each
// one between angle brackets or in a parameter such as `anchor`.
const urlPatterns: ReadonlyMap<string, RegExp> = new Map([
  ['location', /^.*$/gsu],
  ['content-location', /^.*$/gsu],
  ['referer', /^.*$/gsu],
  ['refresh', /(?<==\s*")[^"]+|(?<==\s*')[^']+|(?=[^\s"'])(?<==\s*).+$/gsu],
  ['link', /(?<=<)[^<>]*(?=>)|[^<>"]+/gu],
]);

// In any other header, such as `x-original-url`, each word may be a URL.
const wordPattern = /[^\s"'<>]+/gu;

function redactURLs(
  header: string,
  value: string,
  redaction: Redaction,
  secrets: RedactedSecret[],
): string {
  return value.replaceAll(urlPatterns.get(header) ?? wordPattern, (url) => {
    const redacted = redactURLParams(url, redaction);

    secrets.push(...redacted.secrets);

    return redacted.text;
  });
}

interface ResponseBodyRedaction {
  readonly body: string;
  readonly json: unknown;
  readonly secrets: readonly RedactedSecret[];
}

function redactResponseBody(
  response: ExchangeResponse,
  redaction: Redaction,
): ResponseBodyRedaction {
  if (response.json === null) {
    const text = redactBody(response.body, redaction);

    return { body: String(text.value), json: null, secrets: text.secrets };
  }

  const json = redactBody(response.json, redaction);

  if (json.isChanged) {
    return { body: JSON.stringify(json.value), json: json.value, secrets: json.secrets };
  }

  // The parsed JSON lacks the first value of a key that comes twice, and the text still holds it.
  const text = redactBody(response.body, redaction);

  return {
    body: String(text.value),
    json: json.value,
    secrets: [...json.secrets, ...text.secrets],
  };
}
