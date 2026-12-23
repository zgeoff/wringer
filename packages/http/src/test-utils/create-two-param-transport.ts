// A transport that declares two parameters, so it cannot receive the route, and records each URL.
export function createTwoParamTransport() {
  const calls: string[] = [];

  const transport = (url: URL, init: RequestInit): Promise<Response> => {
    calls.push(url.href);

    return fetch(url, init);
  };

  return { transport, calls };
}
