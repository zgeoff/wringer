import { expect, test } from 'bun:test';
import { buildRedaction } from './build-redaction.ts';
import { redactBody } from './redact-body.ts';

test.each([
  {
    name: 'a login response',
    body: { access_token: 'planted-value', token_type: 'bearer', expires_in: 3600 },
    expected: { access_token: '[redacted:http.body]', token_type: 'bearer', expires_in: 3600 },
  },
  {
    name: 'a field at any depth',
    body: { users: [{ name: 'Ada', auth: { refreshToken: 'planted-value' } }] },
    expected: { users: [{ name: 'Ada', auth: { refreshToken: '[redacted:http.body]' } }] },
  },
  {
    name: 'the ID of a session, and not its status',
    body: { session: { id: 'planted-value', status: 'running' } },
    expected: { session: { id: '[redacted:http.body]', status: 'running' } },
  },
  {
    name: 'a list of fields',
    body: [{ name: 'password', value: 'planted-value' }],
    expected: [{ name: 'password', value: '[redacted:http.body]' }],
  },
  {
    name: 'a list of secrets',
    body: { apiKeys: ['planted-value'] },
    expected: { apiKeys: ['[redacted:http.body]'] },
  },
  {
    name: 'JSON inside a string',
    body: { payload: '{"password":"planted-value","page":2}' },
    expected: { payload: '{"password":"[redacted:http.body]","page":2}' },
  },
  {
    name: 'JSON that was cut short',
    body: '{"page":2,"password": "planted-value',
    expected: '{"page":2,"password": "[redacted:http.body]',
  },
  {
    name: 'a field name with an escape in JSON that was cut short',
    body: String.raw`{"pass\u0077ord":"planted-value`,
    expected: String.raw`{"pass\u0077ord":"[redacted:http.body]`,
  },
  {
    name: 'a form that starts with a separator',
    body: '&password=planted-value',
    expected: '&password=[redacted:http.query.password]',
  },
  {
    name: 'a line of a stream',
    body: 'event: login\ndata: {"token":"planted-value"}\n',
    expected: 'event: login\ndata: {"token":"[redacted:http.body]"}\n',
  },
  {
    name: 'a form',
    body: 'page=2&password=planted-value',
    expected: 'page=2&password=[redacted:http.query.password]',
  },
  {
    name: 'a form in a JSON field',
    body: { sent: 'access_token=planted-value&token_type=bearer' },
    expected: { sent: 'access_token=[redacted:http.query.access_token]&token_type=bearer' },
  },
  {
    name: 'a URL in a sentence',
    body: { text: 'Open https://shop.example/reset?token=planted-value today' },
    expected: {
      text: 'Open https://shop.example/reset?token=[redacted:http.query.token] today',
    },
  },
])('it redacts $name', (row) => {
  const result = redactBody(row.body, buildRedaction({ headers: [], query: [], bodyPaths: [] }));

  expect({
    value: result.value,
    isChanged: result.isChanged,
    learned: [...new Set(result.secrets.map((secret) => secret.value))],
  }).toStrictEqual({ value: row.expected, isChanged: true, learned: ['planted-value'] });
});

test.each([
  { name: 'a count of tokens', body: { usage: { input_tokens: 1200, outputTokens: 90 } } },
  { name: 'an empty or missing secret', body: { token: '', password: null, hasPassword: false } },
  { name: 'plain text', body: 'the token was refused: a = b' },
  { name: 'a form with plain names', body: 'page=2&theme=dark#top' },
  { name: 'no body', body: undefined },
])('it leaves $name alone', (row) => {
  const result = redactBody(row.body, buildRedaction({ headers: [], query: [], bodyPaths: [] }));

  expect(result).toStrictEqual({ value: row.body, secrets: [], isChanged: false });
});

test('it redacts each value of a map of cookies, and learns the ones that are no plain word', () => {
  const result = redactBody(
    { cookies: { sid: 'planted-4f7a21c9', theme: 'dark', cart: 481_516 } },
    buildRedaction({ headers: [], query: [], bodyPaths: [] }),
  );

  expect(result).toStrictEqual({
    value: {
      cookies: {
        sid: '[redacted:http.body]',
        theme: '[redacted:http.body]',
        cart: '[redacted:http.body]',
      },
    },
    secrets: [
      { name: 'http.body', value: 'planted-4f7a21c9' },
      { name: 'http.body', value: '481516' },
    ],
    isChanged: true,
  });
});

test.each([
  { body: '{"token":"planted-value","token":null}', expected: '{"token":null}' },
  { body: '{"otp":481516,"otp":null}', expected: '{"otp":null}' },
  { body: '{"cookies":{"sid":"planted"},"cookies":null}', expected: '{"cookies":null}' },
])('it shows only the last value of a repeated key in $body', (row) => {
  const result = redactBody(row.body, buildRedaction({ headers: [], query: [], bodyPaths: [] }));

  expect(result).toStrictEqual({ value: row.expected, secrets: [], isChanged: true });
});

test('it redacts a numeric passcode and learns it as text', () => {
  const result = redactBody(
    { otp: 481_516 },
    buildRedaction({ headers: [], query: [], bodyPaths: [] }),
  );

  expect(result).toStrictEqual({
    value: { otp: '[redacted:http.body]' },
    secrets: [{ name: 'http.body', value: '481516' }],
    isChanged: true,
  });
});

test('it redacts a configured path beside the fields it finds by name', () => {
  const result = redactBody(
    { card: 'planted-card', token: 'planted-token' },
    buildRedaction({ headers: [], query: [], bodyPaths: ['$.card'] }),
  );

  expect(result).toStrictEqual({
    value: { card: '[redacted:http.body]', token: '[redacted:http.body]' },
    secrets: [
      { name: 'http.body', value: 'planted-card' },
      { name: 'http.body', value: 'planted-token' },
    ],
    isChanged: true,
  });
});

test.each([
  { name: 'quotes', text: '"'.repeat(800_000) },
  { name: 'fields with no end', text: '"token":'.repeat(100_000) },
  { name: 'escapes', text: `"token":"${String.raw`\\`.repeat(400_000)}` },
  { name: 'spaces after a name', text: `"token"${' '.repeat(800_000)}` },
  { name: 'open brackets', text: '[{'.repeat(400_000) },
])('it reads 800,000 characters of $name in under a second', (row) => {
  const redaction = buildRedaction({ headers: [], query: [], bodyPaths: [] });
  const startMs = performance.now();

  redactBody(row.text, redaction);

  expect(performance.now() - startMs).toBeLessThan(1000);
});
