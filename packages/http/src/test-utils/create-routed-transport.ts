import type { HttpTransportRoute } from '../http.ts';

interface RoutedCall {
  readonly url: string;
  readonly route: HttpTransportRoute;
  readonly session: string | null;
}

// A transport that declares the route, leaves the session off when `route.auth` is false, and
// records each call.
export function createRoutedTransport() {
  const calls: RoutedCall[] = [];

  const transport = (url: URL, init: RequestInit, route: HttpTransportRoute): Promise<Response> => {
    const headers = new Headers(init.headers);

    if (route.auth) {
      headers.set('x-session', 'on');
    }

    calls.push({ url: url.href, route, session: headers.get('x-session') });

    return fetch(url, { ...init, headers });
  };

  return { transport, calls };
}
