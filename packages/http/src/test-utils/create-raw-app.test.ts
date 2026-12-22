import { expect, test } from 'bun:test';
import { createRawApp } from './create-raw-app.ts';

test('it answers a request with the exact headers and body it is given', async () => {
  const app = createRawApp(() => 'HTTP/1.1 201 Created\r\nContent-Length: 03\r\n\r\nmug');

  const response = await fetch(app.url);
  const text = await response.text();

  expect({ status: response.status, headers: [...response.headers], text }).toStrictEqual({
    status: 201,
    headers: [['content-length', '03']],
    text: 'mug',
  });
});
