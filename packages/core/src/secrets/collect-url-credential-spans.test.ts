import { expect, test } from 'bun:test';
import { collectURLCredentialSpans } from './collect-url-credential-spans.ts';

test.each([
  { name: 'a password', text: 'to https://shop:pass@db.example/x', found: ['shop:pass'] },
  {
    name: 'a raw @ in the password',
    text: 'x://shop:one@two@three@db.example/x',
    found: ['shop:one@two@three'],
  },
  {
    name: 'a raw / in the password',
    text: 'x://shop:one/two+three@db.example/x',
    found: ['shop:one/two+three'],
  },
  {
    name: 'a raw @ and / in the password',
    text: 'x://shop:one@two/three@db.example/x',
    found: ['shop:one@two/three'],
  },
  {
    name: 'a raw :// in the password',
    text: 'x://shop:one://two@db.example/x',
    found: ['shop:one://two'],
  },
  {
    name: 'a raw ? and # in the password',
    text: 'x://shop:one?two#three@db.example/x',
    found: ['shop:one?two#three'],
  },
  { name: 'an empty user', text: 'redis://:pass@db.example', found: [':pass'] },
  {
    name: 'a token sent as the user',
    text: 'clone https://planted-token@git.example/shop.git',
    found: ['planted-token'],
  },
  { name: 'a URL with no scheme', text: '//shop:pass@db.example/x', found: ['shop:pass'] },
  {
    name: 'a raw @ and / in the password of a URL with no scheme',
    text: '"//shop:one@two/three@db.example/x"',
    found: ['shop:one@two/three'],
  },
  {
    name: 'a user of a URL with no scheme',
    text: '//planted-token@db.example/x',
    found: ['planted-token'],
  },
  {
    name: 'slashes that JSON escaped',
    text: String.raw`{"url":"https:\/\/shop:one\/two@db.example\/x"}`,
    found: [String.raw`shop:one\/two`],
  },
  {
    name: 'two URLs in one JSON text',
    text: '["https://a:one@x.example/","https://b:two@y.example/"]',
    found: ['a:one', 'b:two'],
  },
  {
    name: 'a URL after one with a port',
    text: 'http://x.example:80/,https://b:two@y.example/',
    found: ['b:two'],
  },
])('it finds $name', (row) => {
  const spans = collectURLCredentialSpans(row.text);

  expect({ found: spans.map((span) => row.text.slice(span.start, span.end)) }).toStrictEqual({
    found: [...row.found],
  });
});

test.each([
  'http://127.0.0.1:4100/api',
  'http://localhost:3000/@shop/cart@2x.png',
  'http://[::1]:3000/@shop',
  'https://shop.example/@owner',
  'https://shop.example?email=ada@mail.example',
  '["https://shop.example","ada@mail.example"]',
  'https://shop.example, then ada@mail.example',
  'src//cart@2x.png',
  'postgres://[redacted]@db.example/x',
  'no URL here, ada@mail.example',
])('it finds nothing in %s', (text) => {
  expect(collectURLCredentialSpans(text)).toStrictEqual([]);
});

test.each([
  { name: 'letters and digits', text: 'ab12'.repeat(200_000) },
  { name: 'schemes with no host', text: 'a://'.repeat(200_000) },
  { name: 'schemes with a user and no @', text: 'a://b:c/'.repeat(100_000) },
  { name: 'schemes with a user before one @', text: `${'a://b:80/'.repeat(90_000)}@` },
  { name: 'quoted schemes before one @', text: `${'a://b:c/"'.repeat(90_000)}@` },
  { name: 'colons', text: `a://${':'.repeat(800_000)}` },
])('it reads 800,000 characters of $name in under a second', (row) => {
  const startMs = performance.now();

  collectURLCredentialSpans(row.text);

  expect(performance.now() - startMs).toBeLessThan(1000);
});
