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
  {
    name: 'a raw space in the password',
    text: 'to x://shop:one two three@db.example/x now',
    found: ['shop:one two three'],
  },
  {
    name: 'a password that starts with a space',
    text: 'x://shop: one@db.example/x',
    found: ['shop: one'],
  },
  {
    name: 'a password with a scheme mark and a space',
    text: 'x://shop:one://two three@db.example/x',
    found: ['shop:one://two three'],
  },
  {
    name: 'a password that starts with a slash',
    text: 'x://shop:/one@db.example/x',
    found: ['shop:/one'],
  },
  {
    name: 'a comma in the user of a password with a slash',
    text: 'x://sh,op:one/two@db.example/x',
    found: ['sh,op:one/two'],
  },
  { name: 'a lone user with a comma', text: 'x://one,two@db.example/x', found: ['one,two'] },
  { name: 'a lone user with a brace', text: 'x://one{two}@db.example/x', found: ['one{two}'] },
  {
    name: 'a percent-encoded URL',
    text: '/login?next=x%3A%2F%2Fshop%3Aone%2540two%40db.example%2Fx&page=2',
    found: ['shop%3Aone%2540two'],
  },
  {
    name: 'an encoded URL with a raw quote and a raw colon in it',
    text: "next=x%3A%2F%2Fshop:one'two%40db.example",
    found: ["shop:one'two"],
  },
  {
    name: 'an encoded lone user with a quote',
    text: "next=x%3A%2F%2Fone'two%40db.example",
    found: ["one'two"],
  },
  {
    name: 'a URL encoded twice',
    text: 'next=x%253A%252F%252Fshop%253Aone%2540db.example',
    found: ['shop%253Aone'],
  },
  {
    name: 'an encoded URL in the password of another',
    text: 'x://shop:a%3A%2F%2Fb%3Ac%40d@db.example',
    found: ['shop:a%3A%2F%2Fb%3Ac%40d'],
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
  'http://localhost:3000. Then ask ada@mail.example',
  'https://shop.example: one\nada@mail.example',
  'postgres://[redacted]@db.example/x',
  '/share?url=https%3A%2F%2Fshop.example%2F%3Femail%3Dada%40mail.example',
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
  { name: 'schemes with a password and a space', text: 'a://b:c '.repeat(100_000) },
  { name: 'schemes, spaces and one @', text: `${'a://b:c '.repeat(100_000)}@` },
  { name: 'encoded URLs', text: `${'a%3A%2F%2Fb%3Ac'.repeat(50_000)}%40` },
  { name: 'escapes', text: `%253A%252F%252F${'%25'.repeat(260_000)}%2540` },
  { name: 'colons', text: `a://${':'.repeat(800_000)}` },
])('it reads 800,000 characters of $name in under a second', (row) => {
  const startMs = performance.now();

  collectURLCredentialSpans(row.text);

  expect(performance.now() - startMs).toBeLessThan(1000);
});
