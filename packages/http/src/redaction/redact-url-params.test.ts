import { expect, test } from 'bun:test';
import { buildRedaction } from './build-redaction.ts';
import { redactURLParams } from './redact-url-params.ts';

function setupTest() {
  return { redaction: buildRedaction({ headers: [], query: ['ticket'], bodyPaths: [] }) };
}

test.each([
  {
    name: 'the fragment',
    text: '/callback#access_token=planted-value&token_type=bearer&state=1',
    expected: '/callback#access_token=[redacted:http.query.access_token]&token_type=bearer&state=1',
  },
  {
    name: 'the query and the fragment',
    text: '/callback?code=planted-value#id_token=planted-value',
    expected: '/callback?code=[redacted:http.query.code]#id_token=[redacted:http.query.id_token]',
  },
  {
    name: 'a fragment that starts with a route',
    text: '/#/callback?access_token=planted-value',
    expected: '/#/callback?access_token=[redacted:http.query.access_token]',
  },
  {
    name: 'a parameter that only its name gives away',
    text: '/callback#refresh_token=planted-value',
    expected: '/callback#refresh_token=[redacted:http.query.refresh_token]',
  },
  {
    name: 'a configured parameter in the fragment',
    text: '/callback#Ticket=planted-value',
    expected: '/callback#Ticket=[redacted:http.query.ticket]',
  },
  {
    name: 'a URL inside a parameter',
    text: '/login?next=%2Freset%3Ftoken%3Dplanted-value&page=2',
    expected: '/login?next=%2Freset%3Ftoken%3D[redacted:http.query.token]&page=2',
  },
  {
    name: 'a URL inside a parameter that holds a stray %',
    text: '/login?next=%2Freset%3Ftoken%3Dplanted-value%26off%3D5%',
    expected: '/login?next=%2Freset%3Ftoken%3D[redacted:http.query.token]%26off%3D5%25',
  },
  {
    name: 'a URL inside a parameter that holds a bad escape',
    text: '/login?next=%2Freset%3F%FF%26token%3Dplanted-value',
    expected: '/login?next=%2Freset%3F%EF%BF%BD%26token%3D[redacted:http.query.token]',
  },
  ...['pwd', 'pass', 'otp', 'ticket', 'sig'].map((name) => ({
    name: `the parameter ${name}`,
    text: `/login?${name}=planted-value`,
    expected: `/login?${name}=[redacted:http.query.${name}]`,
  })),
  {
    name: 'a parameter after a semicolon in the query',
    text: '/login?page=2;token=planted-value',
    expected: '/login?page=2;token=[redacted:http.query.token]',
  },
  {
    name: 'a parameter of a path segment',
    text: '/cart;jsessionid=planted-value/items?page=2',
    expected: '/cart;jsessionid=[redacted:http.query.jsessionid]/items?page=2',
  },
  {
    name: 'a parameter whose name holds a slash',
    text: '/login?api%2Ftoken=planted-value',
    expected: '/login?api%2Ftoken=[redacted:http.query.api-token]',
  },
])('it redacts $name', (row) => {
  const ctx = setupTest();
  const result = redactURLParams(row.text, ctx.redaction);

  expect({
    text: result.text,
    values: [...new Set(result.secrets.map((secret) => secret.value))],
  }).toStrictEqual({ text: row.expected, values: ['planted-value'] });
});

test.each(['/orders?page=2#top', '/orders?next=%2Fcart%3Fpage%3D2', '/#/orders?page=2', '/orders'])(
  'it keeps %s as it is',
  (text) => {
    const ctx = setupTest();

    expect(redactURLParams(text, ctx.redaction)).toStrictEqual({ text, secrets: [] });
  },
);

test('it redacts a secret that holds a semicolon whole, and learns it with and without its end', () => {
  const ctx = setupTest();

  expect(redactURLParams('/login?token=planted-value;page=2', ctx.redaction)).toStrictEqual({
    text: '/login?token=[redacted:http.query.token]',
    secrets: [
      { name: 'http.query.token', value: 'planted-value;page=2' },
      { name: 'http.query.token', value: 'planted-value' },
    ],
  });
});

test('it redacts the whole value of a URL nested too deep to read', () => {
  const ctx = setupTest();
  const text = `/${'?a=/'.repeat(5000)}?%74oken=planted-value`;
  const result = redactURLParams(text, ctx.redaction);

  expect({ leaks: result.text.includes('planted-value'), secrets: result.secrets }).toStrictEqual({
    leaks: false,
    secrets: [{ name: 'http.query', value: 'planted-value' }],
  });
});
