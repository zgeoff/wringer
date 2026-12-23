import { expect, test } from 'bun:test';
import { createTwoParamTransport } from './create-two-param-transport.ts';

test('it declares two parameters, answers from the app and records the URL', async () => {
  const twoParam = createTwoParamTransport();

  const response = await twoParam.transport(new URL('https://shop.example/api/cart'), {
    method: 'GET',
  });

  const body: unknown = await response.json();

  expect({ declared: twoParam.transport.length, body, calls: twoParam.calls }).toStrictEqual({
    declared: 2,
    body: { method: 'GET', path: '/api/cart' },
    calls: ['https://shop.example/api/cart'],
  });
});
