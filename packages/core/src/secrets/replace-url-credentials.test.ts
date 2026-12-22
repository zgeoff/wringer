import { expect, test } from 'bun:test';
import { replaceURLCredentials } from './replace-url-credentials.ts';

test.each([
  {
    name: 'a password',
    text: 'to https://shop:pass@db.example/x',
    expected: 'to https://[gone]@db.example/x',
  },
  {
    name: 'a raw @ in the password',
    text: 'postgres://shop:one@two@three@db.example/x',
    expected: 'postgres://[gone]@db.example/x',
  },
  {
    name: 'a raw / in the password',
    text: 'postgres://shop:one/two+three@db.example/x',
    expected: 'postgres://[gone]@db.example/x',
  },
  {
    name: 'a raw ? and # in the password',
    text: 'postgres://shop:one?two#three@db.example/x',
    expected: 'postgres://[gone]@db.example/x',
  },
  {
    name: 'an empty user',
    text: 'redis://:pass@db.example',
    expected: 'redis://[gone]@db.example',
  },
  {
    name: 'a token sent as the user',
    text: 'clone https://planted-token@git.example/shop.git',
    expected: 'clone https://[gone]@git.example/shop.git',
  },
  {
    name: 'slashes that JSON escaped',
    text: String.raw`{"url":"https:\/\/shop:pass@db.example\/x"}`,
    expected: String.raw`{"url":"https:\/\/[gone]@db.example\/x"}`,
  },
  {
    name: 'two URLs with no space between',
    text: 'https://a:one@x.example/,https://b:two@y.example/',
    expected: 'https://[gone]@x.example/,https://[gone]@y.example/',
  },
])('it replaces $name', (row) => {
  expect(replaceURLCredentials(row.text, '[gone]')).toBe(row.expected);
});

test.each([
  'http://127.0.0.1:4100/api',
  'http://localhost:3000/@shop/cart@2x.png',
  'http://[::1]:3000/@shop',
  'https://shop.example/@owner',
  'https://shop.example?email=ada@mail.example',
  '["https://shop.example","ada@mail.example"]',
  'https://shop.example, then ada@mail.example',
  'no URL here, ada@mail.example',
])('it leaves %s alone', (text) => {
  expect(replaceURLCredentials(text, '[gone]')).toBe(text);
});

test('it gives the same text when applied twice', () => {
  const once = replaceURLCredentials('x://a:b@c@d.example', '[redacted:url-credentials]');

  expect(replaceURLCredentials(once, '[redacted:url-credentials]')).toBe(once);
});

test.each([
  { name: 'letters and digits', text: 'ab12'.repeat(200_000) },
  { name: 'schemes with no host', text: 'a://'.repeat(200_000) },
  { name: 'schemes with a user and no @', text: 'a://b:c/'.repeat(100_000) },
  { name: 'colons', text: `a://${':'.repeat(800_000)}` },
])('it reads 800,000 characters of $name in under a second', (row) => {
  const startMs = performance.now();

  replaceURLCredentials(row.text, '[gone]');

  expect(performance.now() - startMs).toBeLessThan(1000);
});
