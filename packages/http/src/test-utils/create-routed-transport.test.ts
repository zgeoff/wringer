import { expect, mock, test } from 'bun:test';
import { HttpResponse, http } from 'msw';
import { createRoutedTransport } from './create-routed-transport.ts';
import { network } from './network.ts';

test.each([
  { auth: true, session: 'on' },
  { auth: false, session: null },
])('it sends and records the session as $session when auth is $auth', async (row) => {
  const routed = createRoutedTransport();
  const received = mock<(session: string | null) => void>();

  network.use(
    http.get('https://shop.example/api/cart', (info) => {
      received(info.request.headers.get('x-session'));

      return HttpResponse.json({});
    }),
  );

  await routed.transport(
    new URL('https://shop.example/api/cart'),
    { method: 'GET' },
    { endpoint: 'web', auth: row.auth },
  );

  expect({ sent: received.mock.calls, calls: routed.calls }).toStrictEqual({
    sent: [[row.session]],
    calls: [
      {
        url: 'https://shop.example/api/cart',
        route: { endpoint: 'web', auth: row.auth },
        session: row.session,
      },
    ],
  });
});
