import { expect, mock, test } from 'bun:test';
import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import {
  brotliCompressSync,
  deflateRawSync,
  deflateSync,
  gzipSync,
  zstdCompressSync,
} from 'node:zlib';
import { createTestSession } from '@wringer/core/test-utils/create-test-session.ts';
import { startStubServer } from '@zgeoff/testing/server';
import { HttpResponse, delay, http } from 'msw';
import type { HttpTransport, HttpTransportRoute } from './http.ts';
import { bodyEncoders } from './test-utils/body-encoders.ts';
import { buildBrokenBody } from './test-utils/build-broken-body.ts';
import { buildChunkedBody } from './test-utils/build-chunked-body.ts';
import { buildStalledBody } from './test-utils/build-stalled-body.ts';
import { createHttpWringer } from './test-utils/create-http-wringer.ts';
import { createLoopbackApp } from './test-utils/create-loopback-app.ts';
import { createRawApp } from './test-utils/create-raw-app.ts';
import { network } from './test-utils/network.ts';
import { ADMIN_API_URL, SHOP_API_URL, shopRequests } from './test-utils/shop-handlers.ts';

async function setupTest() {
  const wringer = createHttpWringer(SHOP_API_URL);

  const shop = await createTestSession({ wringer });

  const transport = mock<HttpTransport>((url, init) => fetch(url, init));
  const transportWringer = createHttpWringer(SHOP_API_URL, transport);

  const transportShop = await createTestSession({
    wringer: transportWringer,
  });

  const app = createLoopbackApp();
  const loopbackWringer = createHttpWringer(app.url);

  const loopbackShop = await createTestSession({
    wringer: loopbackWringer,
  });

  // A real server, because msw answers inside the process and frames no body.
  const answer = mock<(request: Request) => Response>(() => new Response());
  const server = startStubServer((request) => answer(request));
  const serverWringer = createHttpWringer(server.url);

  const serverShop = await createTestSession({
    wringer: serverWringer,
  });

  const answerRaw = mock<() => string>(() => 'HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n');
  const rawApp = createRawApp(() => answerRaw());
  const rawWringer = createHttpWringer(rawApp.url);

  const rawShop = await createTestSession({
    wringer: rawWringer,
  });

  const failing = mock<HttpTransport>((url, init) =>
    url.pathname === '/'
      ? fetch(url, init)
      : Promise.reject(new Error(`connect failed for ${url.href}`)),
  );

  const failingWringer = createHttpWringer(SHOP_API_URL, failing);

  const failingShop = await createTestSession({
    wringer: failingWringer,
  });

  const redactingWringer = createHttpWringer(SHOP_API_URL, undefined, {
    headers: ['x-shop-trace'],
    query: ['signature'],
    bodyPaths: ['$.method'],
  });

  const redactingShop = await createTestSession({
    wringer: redactingWringer,
  });

  // A transport that declares the route, and leaves the session off when `route.auth` is false.
  const routed: { url: string; route: HttpTransportRoute; session: string | null }[] = [];

  const routedTransport = (
    url: URL,
    init: RequestInit,
    route: HttpTransportRoute,
  ): Promise<Response> => {
    const headers = new Headers(init.headers);

    if (route.auth) {
      headers.set('x-session', 'on');
    }

    routed.push({ url: url.href, route, session: headers.get('x-session') });

    return fetch(url, { ...init, headers });
  };

  const routedWringer = createHttpWringer(SHOP_API_URL, routedTransport);

  const routedShop = await createTestSession({ wringer: routedWringer });

  // A transport that declares two parameters, so it cannot receive the route.
  const twoParamCalls: string[] = [];

  const twoParamWringer = createHttpWringer(SHOP_API_URL, (url, init) => {
    twoParamCalls.push(url.href);

    return fetch(url, init);
  });

  const twoParamShop = await createTestSession({
    wringer: twoParamWringer,
  });

  return {
    answer,
    server,
    runOnServer: (path: readonly string[], args: unknown = {}) =>
      serverShop.dispatch(serverWringer, path, args, { ...serverShop.session, target: 'local' }),
    serverRoot: serverShop.repo.root,
    answerRaw,
    runOnRawApp: (path: readonly string[], args: unknown = {}) =>
      rawShop.dispatch(rawWringer, path, args, { ...rawShop.session, target: 'local' }),
    routed,
    twoParamCalls,
    runRouted: (target: string, path: readonly string[], args: unknown = {}) =>
      routedShop.dispatch(routedWringer, path, args, { ...routedShop.session, target }),
    runTwoParam: (target: string, path: readonly string[], args: unknown = {}) =>
      twoParamShop.dispatch(twoParamWringer, path, args, { ...twoParamShop.session, target }),
    readRoutedEvidence: async (path: string) => {
      const evidence: unknown = await Bun.file(join(routedShop.repo.root, path)).json();

      return evidence;
    },

    // Every file wringer keeps for an upload or a report: the features folders and the run logs.
    readSinks: async (root: string): Promise<string> => {
      const stateDir = join(root, wringer.stateDir);

      const names = await readdir(stateDir, { recursive: true });

      const sinks = names.filter(
        (name) => /(?:^|\/)features\//u.test(name) || name.endsWith('/log.ndjson'),
      );

      const texts = await Promise.all(
        sinks.map(async (name) => {
          const info = await stat(join(stateDir, name));

          return info.isFile() ? readFile(join(stateDir, name), 'utf8') : '';
        }),
      );

      return texts.join('\n');
    },
    stdout: () => shop.lines.join('\n'),
    redactingRoot: redactingShop.repo.root,
    readRedactingEvidence: async (path: string) => {
      const evidence: unknown = await Bun.file(join(redactingShop.repo.root, path)).json();

      return evidence;
    },
    runRedacting: (path: readonly string[], args: unknown = {}) =>
      redactingShop.dispatch(redactingWringer, path, args, {
        ...redactingShop.session,
        target: 'local',
      }),
    runFailing: (path: readonly string[], args: unknown = {}) =>
      failingShop.dispatch(failingWringer, path, args, { ...failingShop.session, target: 'local' }),
    root: shop.repo.root,
    transport,
    stopApp: () => app.stop(),
    runWithTransport: (path: readonly string[], args: unknown = {}) =>
      transportShop.dispatch(transportWringer, path, args, {
        ...transportShop.session,
        target: 'local',
      }),
    runOnLoopback: (path: readonly string[], args: unknown = {}) =>
      loopbackShop.dispatch(loopbackWringer, path, args, {
        ...loopbackShop.session,
        target: 'local',
      }),
    readEvidence: async (path: string) => {
      const evidence: unknown = await Bun.file(join(shop.repo.root, path)).json();

      return evidence;
    },
    run: (target: string, path: readonly string[], args: unknown = {}) =>
      shop.dispatch(wringer, path, args, { ...shop.session, target }),
  };
}

test('it sends a GET and keeps the response as evidence', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['attach']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['http', 'request'], { path: '/api/cart' });
  const evidence = await ctx.readEvidence(result.envelope.evidence[0]?.path ?? '');

  expect({ data: result.envelope.data, evidence }).toStrictEqual({
    data: {
      status: 200,
      headers: expect.objectContaining({ 'content-type': 'application/json' }),
      body: '{"method":"GET","path":"/api/cart"}',
      json: { method: 'GET', path: '/api/cart' },
    },
    evidence: {
      endpoint: 'web',
      auth: true,
      request: {
        method: 'GET',
        path: '/api/cart',
        headers: {},
        url: 'https://shop.example/api/cart',
      },
      response: expect.objectContaining({ status: 200 }),
    },
  });
});

test('it sends a JSON body with its content type', async () => {
  const ctx = await setupTest();

  const received = mock<(body: unknown, contentType: string | null) => void>();

  network.use(
    http.post(`${SHOP_API_URL}/api/orders`, async (resolver) => {
      const body: unknown = await resolver.request.json();

      received(body, resolver.request.headers.get('content-type'));

      return HttpResponse.json({ ordered: true });
    }),
  );

  await ctx.run('local', ['attach']);
  await ctx.run('local', ['doctor']);

  await ctx.run('local', ['http', 'request'], {
    method: 'POST',
    path: '/api/orders',
    body: { item: 'mug', count: 2 },
  });

  expect(received).toHaveBeenCalledExactlyOnceWith({ item: 'mug', count: 2 }, 'application/json');
});

test('it sends a JSON body with the content type the caller set, in any letter case', async () => {
  const ctx = await setupTest();

  const received = mock<(contentType: string | null) => void>();

  network.use(
    http.post(`${SHOP_API_URL}/api/orders`, (resolver) => {
      received(resolver.request.headers.get('content-type'));

      return HttpResponse.json({ ordered: true });
    }),
  );

  await ctx.run('local', ['attach']);
  await ctx.run('local', ['doctor']);

  await ctx.run('local', ['http', 'request'], {
    method: 'POST',
    path: '/api/orders',
    header: ['Content-Type: application/vnd.api+json'],
    body: { item: 'mug' },
  });

  expect(received).toHaveBeenCalledExactlyOnceWith('application/vnd.api+json');
});

test('it refuses a POST on a read-only target with exit code 3 and the target hint', async () => {
  const ctx = await setupTest();

  await ctx.run('prod', ['attach']);
  await ctx.run('prod', ['doctor']);

  const result = await ctx.run('prod', ['http', 'request'], {
    method: 'POST',
    path: '/api/orders',
  });

  expect({
    exitCode: result.exitCode,
    error: result.envelope.error,
    requests: shopRequests.filter((request) => request.startsWith('POST')),
  }).toStrictEqual({
    exitCode: 3,
    error: {
      code: 'read-only',
      message: '`http request` is a write, and target prod is read-only.',
      hint: 'prod is read-only: reproduce the order on local.',
    },
    requests: [],
  });
});

test('it refuses a POST inside an action that declared a read, at the client call', async () => {
  const ctx = await setupTest();

  await ctx.run('prod', ['attach']);
  await ctx.run('prod', ['doctor']);

  const result = await ctx.run('prod', ['action', 'sneak-order']);

  expect({
    exitCode: result.exitCode,
    error: result.envelope.error,
    requests: shopRequests.filter((request) => request.startsWith('POST')),
  }).toStrictEqual({
    exitCode: 3,
    error: {
      code: 'read-only',
      message: 'POST /api/orders is a write, and the target is read-only.',
      hint: 'prod is read-only: reproduce the order on local.',
    },
    requests: [],
  });
});

test('it sends a POST the read-only target grants', async () => {
  const ctx = await setupTest();

  await ctx.run('prod', ['attach']);
  await ctx.run('prod', ['doctor']);

  const result = await ctx.run('prod', ['http', 'request'], {
    method: 'POST',
    path: '/api/search',
    body: { query: 'mug' },
  });

  expect({ exitCode: result.exitCode, request: shopRequests.at(-1) }).toStrictEqual({
    exitCode: 0,
    request: 'POST /api/search',
  });
});

test('it refuses a path that leaves the app origin with a usage error', async () => {
  const ctx = await setupTest();

  await ctx.run('prod', ['attach']);
  await ctx.run('prod', ['doctor']);

  const result = await ctx.run('prod', ['http', 'request'], {
    method: 'POST',
    path: '//127.0.0.1:9/api/search',
    body: { query: 'mug' },
  });

  expect({ exitCode: result.exitCode, code: result.envelope.error?.code }).toStrictEqual({
    exitCode: 2,
    code: 'usage',
  });
});

test('it fails the doctor with a usage error when the target has no endpoint for the client', async () => {
  const ctx = await setupTest();

  await ctx.run('bare', ['attach']);

  const result = await ctx.run('bare', ['doctor']);

  expect(result.envelope.data).toStrictEqual({
    passed: false,
    results: [
      {
        name: 'http.reachable',
        status: 'failed',
        durationMs: expect.any(Number),
        code: 'usage',
        message: 'Target bare has no endpoint web.',
      },
    ],
  });
});

test('it fails the doctor with a usage error when the endpoint is named after an inherited key', async () => {
  const ctx = await setupTest();

  await ctx.run('inherited', ['attach']);

  const result = await ctx.run('inherited', ['doctor']);

  expect(result.envelope.data).toStrictEqual({
    passed: false,
    results: [
      {
        name: 'http.reachable',
        status: 'failed',
        durationMs: expect.any(Number),
        code: 'usage',
        message: 'Target inherited has no endpoint constructor.',
      },
    ],
  });
});

test.each(['GET', 'HEAD'])('it refuses a JSON body on a %s with a usage error', async (method) => {
  const ctx = await setupTest();

  await ctx.run('local', ['attach']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['http', 'request'], {
    method,
    path: '/api/cart',
    body: { item: 'mug' },
  });

  expect({
    exitCode: result.exitCode,
    code: result.envelope.error?.code,
    message: result.envelope.error?.message,
  }).toStrictEqual({
    exitCode: 2,
    code: 'usage',
    message: `A ${method} request cannot send a JSON body.`,
  });
});

test('it refuses a header that is not valid HTTP with a usage error', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['attach']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['http', 'request'], {
    path: '/api/cart',
    header: ['bad name: mug'],
  });

  expect({ exitCode: result.exitCode, code: result.envelope.error?.code }).toStrictEqual({
    exitCode: 2,
    code: 'usage',
  });
});

test('it returns a redirect from a granted POST without following it', async () => {
  const ctx = await setupTest();

  network.use(
    http.post(
      `${SHOP_API_URL}/api/search`,
      () => new HttpResponse(null, { status: 307, headers: { location: '/api/orders' } }),
    ),
  );

  await ctx.run('prod', ['attach']);
  await ctx.run('prod', ['doctor']);

  const result = await ctx.run('prod', ['http', 'request'], {
    method: 'POST',
    path: '/api/search',
  });

  expect({
    exitCode: result.exitCode,
    data: result.envelope.data,
    followed: shopRequests.filter((request) => request.endsWith(' /api/orders')),
  }).toStrictEqual({
    exitCode: 0,
    data: {
      status: 307,
      headers: { location: '/api/orders' },
      body: '',
      json: null,
    },
    followed: [],
  });
});

test('it fails the doctor with the refusal when nothing listens on the app port', async () => {
  const ctx = await setupTest();

  await ctx.runOnLoopback(['attach']);
  await ctx.stopApp();

  const result = await ctx.runOnLoopback(['doctor']);

  expect({ exitCode: result.exitCode, data: result.envelope.data }).toStrictEqual({
    exitCode: 1,
    data: {
      passed: false,
      results: [
        {
          name: 'http.reachable',
          status: 'failed',
          code: 'environment',
          message: expect.stringContaining('ECONNREFUSED'),
          durationMs: expect.any(Number),
        },
      ],
    },
  });
});

test('it answers a request the app port refuses with an environment error and exit code 4', async () => {
  const ctx = await setupTest();

  await ctx.runOnLoopback(['attach']);
  await ctx.runOnLoopback(['doctor']);
  await ctx.stopApp();

  const result = await ctx.runOnLoopback(['http', 'request'], { path: '/api/cart' });

  expect({ exitCode: result.exitCode, error: result.envelope.error }).toStrictEqual({
    exitCode: 4,
    error: expect.objectContaining({
      code: 'environment',
      message: expect.stringContaining('ECONNREFUSED'),
    }),
  });
});

test('it sends each request through the transport the repo passes', async () => {
  const ctx = await setupTest();

  await ctx.runWithTransport(['attach']);
  await ctx.runWithTransport(['doctor']);

  const result = await ctx.runWithTransport(['http', 'request'], { path: '/api/cart' });

  expect({
    data: result.envelope.data,
    calls: ctx.transport.mock.calls,
    requests: shopRequests,
  }).toStrictEqual({
    data: expect.objectContaining({ status: 200, json: { method: 'GET', path: '/api/cart' } }),
    calls: [
      [
        new URL(`${SHOP_API_URL}/`),
        expect.objectContaining({ method: 'GET' }),
        { endpoint: 'web', auth: true },
      ],
      [
        new URL(`${SHOP_API_URL}/api/cart`),
        expect.objectContaining({ method: 'GET' }),
        { endpoint: 'web', auth: true },
      ],
    ],
    requests: ['GET /', 'GET /api/cart'],
  });
});

test('it answers a response that stalls past the request timeout with a timeout error', async () => {
  const ctx = await setupTest();

  network.use(
    http.get(`${SHOP_API_URL}/api/cart`, async () => {
      await delay('infinite');

      return HttpResponse.json({});
    }),
  );

  await ctx.run('local', ['attach']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['http', 'request'], { path: '/api/cart' });

  expect({ exitCode: result.exitCode, error: result.envelope.error }).toStrictEqual({
    exitCode: 5,
    error: {
      code: 'timeout',
      message: 'GET https://shop.example/api/cart timed out.',
      hint: null,
    },
  });
});

test('it answers a body that stalls after the headers past the request timeout with a timeout error', async () => {
  const ctx = await setupTest();

  network.use(
    http.get(
      `${SHOP_API_URL}/api/cart`,
      () =>
        new HttpResponse(buildStalledBody('{"items":['), {
          headers: { 'content-type': 'application/json' },
        }),
    ),
  );

  await ctx.run('local', ['attach']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['http', 'request'], { path: '/api/cart' });

  expect({ exitCode: result.exitCode, error: result.envelope.error }).toStrictEqual({
    exitCode: 5,
    error: {
      code: 'timeout',
      message: 'GET https://shop.example/api/cart timed out.',
      hint: null,
    },
  });
});

// Only a real fetch errors the body itself when the request's deadline aborts it.
test('it answers a server that stalls part-way through a body with a timeout error', async () => {
  const ctx = await setupTest();

  await ctx.runOnLoopback(['attach']);
  await ctx.runOnLoopback(['doctor']);

  const result = await ctx.runOnLoopback(['http', 'request'], { path: '/stalled' });

  expect({ exitCode: result.exitCode, code: result.envelope.error?.code }).toStrictEqual({
    exitCode: 5,
    code: 'timeout',
  });
});

test('it answers a body that breaks off mid-read with an environment error', async () => {
  const ctx = await setupTest();

  network.use(
    http.get(
      `${SHOP_API_URL}/api/cart`,
      () =>
        new HttpResponse(buildBrokenBody('{"items":[', 'the connection dropped'), {
          headers: { 'content-type': 'application/json' },
        }),
    ),
  );

  await ctx.run('local', ['attach']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['http', 'request'], { path: '/api/cart' });

  expect({ exitCode: result.exitCode, code: result.envelope.error?.code }).toStrictEqual({
    exitCode: 4,
    code: 'environment',
  });
});

test('it asks the app for every encoding it can decode', async () => {
  const ctx = await setupTest();

  await ctx.runOnServer(['attach']);
  await ctx.runOnServer(['http', 'request'], { path: '/api/cart' });

  expect(ctx.server.requests.map((request) => request.headers['accept-encoding'])).toStrictEqual([
    'gzip, deflate, br, zstd',
  ]);
});

test('it asks the app for the encoding the caller names', async () => {
  const ctx = await setupTest();

  await ctx.runOnServer(['attach']);

  await ctx.runOnServer(['http', 'request'], {
    path: '/api/cart',
    header: ['Accept-Encoding: br'],
  });

  expect(ctx.server.requests.map((request) => request.headers['accept-encoding'])).toStrictEqual([
    'br',
  ]);
});

test.each([
  { name: 'gzip', encoding: 'gzip', encoded: gzipSync('{"item":"mug"}') },
  { name: 'x-gzip', encoding: 'x-gzip', encoded: gzipSync('{"item":"mug"}') },
  { name: 'upper-case GZIP', encoding: 'GZIP', encoded: gzipSync('{"item":"mug"}') },
  { name: 'zlib deflate', encoding: 'deflate', encoded: deflateSync('{"item":"mug"}') },
  { name: 'raw deflate', encoding: 'deflate', encoded: deflateRawSync('{"item":"mug"}') },
  { name: 'br', encoding: 'br', encoded: brotliCompressSync('{"item":"mug"}') },
  { name: 'zstd', encoding: 'zstd', encoded: zstdCompressSync('{"item":"mug"}') },
  { name: 'identity', encoding: 'identity', encoded: Buffer.from('{"item":"mug"}') },
  {
    name: 'gzip with identity',
    encoding: 'gzip, identity',
    encoded: gzipSync('{"item":"mug"}'),
  },
])('it returns a sound $name response with its headers unchanged', async (row) => {
  const ctx = await setupTest();

  ctx.answer.mockImplementation(
    () =>
      new Response(row.encoded, {
        status: 201,
        headers: { 'content-encoding': row.encoding, 'content-type': 'application/json' },
      }),
  );

  await ctx.runOnServer(['attach']);

  const result = await ctx.runOnServer(['http', 'request'], { path: '/api/cart' });

  expect(result.envelope.data).toStrictEqual({
    status: 201,
    headers: {
      'content-encoding': row.encoding,
      'content-length': String(row.encoded.length),
      'content-type': 'application/json',
      date: expect.any(String),
    },
    body: '{"item":"mug"}',
    json: { item: 'mug' },
  });
});

test('it returns a sound compressed response that the app sends in chunks', async () => {
  const ctx = await setupTest();

  const encoded = gzipSync('{"item":"mug"}');

  ctx.answer.mockImplementation(
    () =>
      new Response(buildChunkedBody([encoded.subarray(0, 12), encoded.subarray(12)]), {
        headers: { 'content-encoding': 'gzip' },
      }),
  );

  await ctx.runOnServer(['attach']);

  const result = await ctx.runOnServer(['http', 'request'], { path: '/api/cart' });

  expect(result.envelope.data).toStrictEqual({
    status: 200,
    headers: {
      'content-encoding': 'gzip',
      date: expect.any(String),
      'transfer-encoding': 'chunked',
    },
    body: '{"item":"mug"}',
    json: { item: 'mug' },
  });
});

test('it decodes every member of a gzip body', async () => {
  const ctx = await setupTest();

  const encoded = Buffer.concat([gzipSync('{"item":'), gzipSync('"mug"}')]);

  ctx.answer.mockImplementation(
    () => new Response(encoded, { headers: { 'content-encoding': 'gzip' } }),
  );

  await ctx.runOnServer(['attach']);

  const result = await ctx.runOnServer(['http', 'request'], { path: '/api/cart' });

  expect(result.envelope.data).toStrictEqual({
    status: 200,
    headers: {
      'content-encoding': 'gzip',
      'content-length': String(encoded.length),
      'content-type': 'application/octet-stream',
      date: expect.any(String),
    },
    body: '{"item":"mug"}',
    json: { item: 'mug' },
  });
});

test.each(['compress', 'gzip, compress', 'constructor'])(
  'it returns the body as it came when it cannot decode %s',
  async (encoding) => {
    const ctx = await setupTest();

    ctx.answer.mockImplementation(
      () => new Response('as it came', { headers: { 'content-encoding': encoding } }),
    );

    await ctx.runOnServer(['attach']);

    const result = await ctx.runOnServer(['http', 'request'], { path: '/api/cart' });

    expect(result.envelope.data).toStrictEqual({
      status: 200,
      headers: {
        'content-encoding': encoding,
        'content-length': '10',
        'content-type': 'text/plain;charset=utf-8',
        date: expect.any(String),
      },
      body: 'as it came',
      json: null,
    });
  },
);

test.each([
  {
    name: 'HEAD',
    method: 'HEAD',
    statusLine: '200 OK',
    status: 200,
    headers: { 'content-encoding': 'gzip', 'content-length': '23' },
  },
  {
    name: '204',
    method: 'GET',
    statusLine: '204 No Content',
    status: 204,
    headers: { 'content-encoding': 'gzip' },
  },
  {
    name: '304',
    method: 'GET',
    statusLine: '304 Not Modified',
    status: 304,
    headers: { 'content-encoding': 'gzip' },
  },
  {
    name: 'zero-length',
    method: 'GET',
    statusLine: '200 OK',
    status: 200,
    headers: { 'content-encoding': 'gzip', 'content-length': '0' },
  },
  {
    name: 'zero-length, written 00,',
    method: 'GET',
    statusLine: '200 OK',
    status: 200,
    headers: { 'content-encoding': 'gzip', 'content-length': '00' },
  },
])('it returns a $name response that has an encoding and no body', async (row) => {
  const ctx = await setupTest();

  const headerLines = Object.entries(row.headers).map(([name, value]) => `${name}: ${value}\r\n`);

  ctx.answerRaw.mockReturnValue(`HTTP/1.1 ${row.statusLine}\r\n${headerLines.join('')}\r\n`);

  await ctx.runOnRawApp(['attach']);

  const result = await ctx.runOnRawApp(['http', 'request'], {
    method: row.method,
    path: '/api/cart',
  });

  expect(result.envelope.data).toStrictEqual({
    status: row.status,
    headers: row.headers,
    body: '',
    json: null,
  });
});

test('it returns a compressed redirect with each cookie, without following it', async () => {
  const ctx = await setupTest();

  ctx.answer.mockImplementation(
    () =>
      new Response(gzipSync('moved'), {
        status: 302,
        headers: [
          ['content-encoding', 'gzip'],
          ['content-type', 'text/plain'],
          ['location', '/api/basket'],
          ['set-cookie', 'theme=dark'],
          ['set-cookie', 'size=large'],
        ],
      }),
  );

  await ctx.runOnServer(['attach']);

  const result = await ctx.runOnServer(['http', 'request'], { path: '/api/cart' });

  expect({
    data: result.envelope.data,
    paths: ctx.server.requests.map((request) => request.path),
  }).toStrictEqual({
    data: {
      status: 302,
      headers: {
        'content-encoding': 'gzip',
        'content-length': String(gzipSync('moved').length),
        'content-type': 'text/plain',
        date: expect.any(String),
        location: '/api/basket',
        'set-cookie': 'theme=[redacted:http.cookie.theme], size=[redacted:http.cookie.size]',
      },
      body: 'moved',
      json: null,
    },
    paths: ['/api/cart'],
  });
});

test('it returns the word an app says after a cookie holds the same word', async () => {
  const ctx = await setupTest();

  ctx.answer.mockImplementation(() =>
    Response.json({ status: 'active' }, { headers: { 'set-cookie': 'plan=active; Path=/' } }),
  );

  await ctx.runOnServer(['attach']);

  const result = await ctx.runOnServer(['http', 'request'], { path: '/api/cart' });

  expect(result.envelope.data).toMatchObject({ json: { status: 'active' } });
});

test('it gives an action the real token of a login, and keeps the login out of every sink', async () => {
  const ctx = await setupTest();

  ctx.answer.mockImplementation((request) => {
    if (request.method === 'POST') {
      return Response.json({ access_token: 'planted-access-4f7a', token_type: 'bearer' });
    }

    const isLoggedIn = request.headers.get('authorization') === 'Bearer planted-access-4f7a';

    return new Response(null, { status: isLoggedIn ? 200 : 401 });
  });

  await ctx.runOnServer(['attach']);

  const result = await ctx.runOnServer(['action', 'log-in'], {
    email: 'ada@mail.example',
    password: 'planted-password-4f7a',
  });

  const sinks = await ctx.readSinks(ctx.serverRoot);

  expect({
    data: result.envelope.data,
    evidence: result.envelope.evidence.length,
    leaked: sinks.match(/planted-\w+/gu),
    keepsEmail: sinks.includes('ada@mail.example'),
  }).toStrictEqual({ data: { status: 200 }, evidence: 2, leaked: null, keepsEmail: true });
});

test('it keeps the token of a form body out of the evidence and the output', async () => {
  const ctx = await setupTest();

  ctx.answer.mockImplementation(
    () => new Response('access_token=planted-access-4f7a&token_type=bearer'),
  );

  await ctx.runOnServer(['attach']);

  const result = await ctx.runOnServer(['http', 'request'], { path: '/oauth/token' });
  const sinks = await ctx.readSinks(ctx.serverRoot);

  expect({
    data: result.envelope.data,
    leaked: sinks.match(/planted-\w+/gu),
  }).toStrictEqual({
    data: expect.objectContaining({
      body: 'access_token=[redacted:http.query.access_token]&token_type=bearer',
    }),
    leaked: null,
  });
});

test('it masks a token in the path of a URL when the run knows it as a secret', async () => {
  const ctx = await setupTest();

  await ctx.runOnServer(['attach']);

  await ctx.runOnServer(['http', 'request'], {
    path: '/reset/planted-path-token',
    header: ['x-auth: planted-path-token'],
  });

  const sinks = await ctx.readSinks(ctx.serverRoot);

  expect({
    leaks: sinks.includes('planted-path-token'),
    isShown: sinks.includes('/reset/[redacted:http.header.x-auth]'),
  }).toStrictEqual({ leaks: false, isShown: true });
});

test('it keeps the token in the fragment of a redirect out of every sink', async () => {
  const ctx = await setupTest();

  ctx.answer.mockImplementation(
    () =>
      new Response(null, {
        status: 302,
        headers: { location: '/callback#access_token=planted-redirect-token' },
      }),
  );

  await ctx.runOnServer(['attach']);

  const result = await ctx.runOnServer(['http', 'request'], { path: '/login' });
  const sinks = await ctx.readSinks(ctx.serverRoot);

  expect(`${JSON.stringify(result.envelope)}${sinks}`).not.toContain('planted-redirect-token');
});

test.each(bodyEncoders)('it refuses a $name response that was cut short', async (encoder) => {
  const ctx = await setupTest();

  const encoded = encoder.encode('{"items":["blue mug","red mug"]}');
  const cut = encoded.subarray(0, encoded.length / 2);

  ctx.answer.mockImplementation(
    () => new Response(cut, { headers: { 'content-encoding': encoder.encoding } }),
  );

  await ctx.runOnServer(['attach']);

  const result = await ctx.runOnServer(['http', 'request'], {
    path: '/api/cart?token=blue-kettle-7',
  });

  expect({
    exitCode: result.exitCode,
    error: result.envelope.error,
    evidence: result.envelope.evidence,
  }).toStrictEqual({
    exitCode: 4,
    error: {
      code: 'environment',
      message: expect.stringContaining(
        `GET ${ctx.server.url}/api/cart?token=[redacted:http.query.token] failed: Error: the compressed body was cut short or damaged, or has extra bytes after its end (${encoder.encoding}: `,
      ),
      hint: 'Check that the app is up, then run `status`.',
    },
    evidence: [],
  });
});

test.each(bodyEncoders)(
  'it refuses a $name response that the app cuts short in chunks',
  async (encoder) => {
    const ctx = await setupTest();

    const encoded = encoder.encode('{"items":["blue mug","red mug"]}');

    ctx.answer.mockImplementation(
      () =>
        new Response(buildChunkedBody([encoded.subarray(0, -1)]), {
          headers: { 'content-encoding': encoder.encoding },
        }),
    );

    await ctx.runOnServer(['attach']);

    const result = await ctx.runOnServer(['http', 'request'], { path: '/api/cart' });

    expect({ exitCode: result.exitCode, code: result.envelope.error?.code }).toStrictEqual({
      exitCode: 4,
      code: 'environment',
    });
  },
);

test.each(bodyEncoders)(
  'it refuses a $name response with extra bytes after its end',
  async (encoder) => {
    const ctx = await setupTest();

    const encoded = Buffer.concat([encoder.encode('{"item":"mug"}'), Buffer.from('extra')]);

    ctx.answer.mockImplementation(
      () => new Response(encoded, { headers: { 'content-encoding': encoder.encoding } }),
    );

    await ctx.runOnServer(['attach']);

    const result = await ctx.runOnServer(['http', 'request'], { path: '/api/cart' });

    expect({ exitCode: result.exitCode, code: result.envelope.error?.code }).toStrictEqual({
      exitCode: 4,
      code: 'environment',
    });
  },
);

test('it refuses a compressed response that ends before its first byte', async () => {
  const ctx = await setupTest();

  ctx.answer.mockImplementation(
    () =>
      new Response(buildChunkedBody([]), {
        headers: { 'content-encoding': 'gzip' },
      }),
  );

  await ctx.runOnServer(['attach']);

  const result = await ctx.runOnServer(['http', 'request'], { path: '/api/cart' });

  expect({ exitCode: result.exitCode, code: result.envelope.error?.code }).toStrictEqual({
    exitCode: 4,
    code: 'environment',
  });
});

test('it decodes a response with a list of encodings', async () => {
  const ctx = await setupTest();

  const encoded = brotliCompressSync(gzipSync('{"item":"mug"}'));

  ctx.answer.mockImplementation(
    () => new Response(encoded, { headers: { 'content-encoding': 'gzip, br' } }),
  );

  await ctx.runOnServer(['attach']);

  const result = await ctx.runOnServer(['http', 'request'], { path: '/api/cart' });

  expect(result.envelope.data).toStrictEqual({
    status: 200,
    headers: {
      'content-encoding': 'gzip, br',
      'content-length': String(encoded.length),
      'content-type': 'application/octet-stream',
      date: expect.any(String),
    },
    body: '{"item":"mug"}',
    json: { item: 'mug' },
  });
});

test('it answers a compressed body that stalls with a timeout error', async () => {
  const ctx = await setupTest();

  const start = gzipSync('{"item":"mug"}').subarray(0, 12);

  ctx.answer.mockImplementation(
    () => new Response(buildStalledBody(start), { headers: { 'content-encoding': 'gzip' } }),
  );

  await ctx.runOnServer(['attach']);

  const result = await ctx.runOnServer(['http', 'request'], { path: '/api/cart' });

  expect({ exitCode: result.exitCode, code: result.envelope.error?.code }).toStrictEqual({
    exitCode: 5,
    code: 'timeout',
  });
});

test('it passes the doctor when the app answers its health path', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['attach']);

  const result = await ctx.run('local', ['doctor']);

  expect({ exitCode: result.exitCode, data: result.envelope.data }).toStrictEqual({
    exitCode: 0,
    data: {
      passed: true,
      results: [expect.objectContaining({ name: 'http.reachable', status: 'passed' })],
    },
  });
});

test('it fails the doctor when the app answers its health path with a 5xx', async () => {
  const ctx = await setupTest();

  await ctx.run('broken', ['attach']);

  const result = await ctx.run('broken', ['doctor']);

  expect({ exitCode: result.exitCode, data: result.envelope.data }).toStrictEqual({
    exitCode: 1,
    data: {
      passed: false,
      results: [expect.objectContaining({ name: 'http.reachable', status: 'failed' })],
    },
  });
});

test('it keeps a planted query token and cookie out of the features folder, the run log, stdout and the envelope', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['attach']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['http', 'request'], {
    path: '/api/orders?token=planted-query-token',
    header: ['cookie: sid=planted-cookie-token'],
  });

  const everything = [
    await ctx.readSinks(ctx.root),
    ctx.stdout(),
    JSON.stringify(result.envelope),
  ].join('\n');

  expect({
    leaked: everything.match(/planted-(?:query|cookie)-token/gu),
    kept: everything.includes('http.query.token') && everything.includes('http.cookie.sid'),
  }).toStrictEqual({ leaked: null, kept: true });
});

test('it redacts a configured header, query parameter and body path in the evidence', async () => {
  const ctx = await setupTest();

  await ctx.runRedacting(['attach']);
  await ctx.runRedacting(['doctor']);

  const result = await ctx.runRedacting(['http', 'request'], {
    path: '/api/cart?signature=planted-signature',
    header: ['x-shop-trace: planted-trace'],
  });

  const evidence = await ctx.readRedactingEvidence(result.envelope.evidence[0]?.path ?? '');

  expect({ data: result.envelope.data, evidence }).toStrictEqual({
    data: expect.objectContaining({
      body: '{"method":"[redacted:http.body]","path":"/api/cart"}',
      json: { method: '[redacted:http.body]', path: '/api/cart' },
    }),
    evidence: {
      endpoint: 'web',
      auth: true,
      request: {
        method: 'GET',
        path: '/api/cart?signature=[redacted:http.query.signature]',
        headers: { 'x-shop-trace': '[redacted:http.header.x-shop-trace]' },
        url: `${SHOP_API_URL}/api/cart?signature=[redacted:http.query.signature]`,
      },
      response: expect.objectContaining({
        json: { method: '[redacted:http.body]', path: '/api/cart' },
      }),
    },
  });
});

test('it answers a transport failure on a redacted query without the value', async () => {
  const ctx = await setupTest();

  await ctx.runFailing(['attach']);
  await ctx.runFailing(['doctor']);

  const result = await ctx.runFailing(['http', 'request'], {
    path: '/api/cart?token=planted-query-token',
  });

  expect({
    code: result.envelope.error?.code,
    message: result.envelope.error?.message,
  }).toStrictEqual({
    code: 'environment',
    message: `GET ${SHOP_API_URL}/api/cart?token=[redacted:http.query.token] failed: Error: connect failed for ${SHOP_API_URL}/api/cart?token=[redacted:http.query.token]`,
  });
});

test('it scrubs an Authorization token that an action passes on into its data', async () => {
  const ctx = await setupTest();

  await ctx.run('local', ['attach']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['action', 'send-auth'], { token: 'planted-auth-token' });

  expect(result.envelope.data).toStrictEqual({
    sent: '[redacted:http.header.authorization]',
    isReal: true,
  });
});

test('it writes no evidence file for a request with evidence off, and the action gets the real response', async () => {
  const ctx = await setupTest();

  await ctx.runRedacting(['attach']);
  await ctx.runRedacting(['doctor']);

  const result = await ctx.runRedacting(['action', 'send-auth'], { token: 'planted-auth-token' });

  expect({ evidence: result.envelope.evidence, data: result.envelope.data }).toStrictEqual({
    evidence: [],
    data: { sent: '[redacted:http.header.authorization]', isReal: true },
  });
});

test('it keeps two planted set-cookie values out of every sink when the body echoes them', async () => {
  const ctx = await setupTest();

  network.use(
    http.get(`${SHOP_API_URL}/api/login`, () =>
      HttpResponse.json(
        { echoed: ['planted-first-cookie', 'planted-second-cookie'] },
        {
          headers: [
            ['set-cookie', 'sid=planted-first-cookie; Path=/'],
            ['set-cookie', 'cart=planted-second-cookie; Path=/'],
          ],
        },
      ),
    ),
  );

  await ctx.run('local', ['attach']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['http', 'request'], { path: '/api/login' });

  const everything = [
    await ctx.readSinks(ctx.root),
    ctx.stdout(),
    JSON.stringify(result.envelope),
  ].join('\n');

  expect(everything.match(/planted-(?:first|second)-cookie/gu)).toBeNull();
});

test('it keeps the unquoted copy of a quoted request cookie out of every sink when the body echoes it', async () => {
  const ctx = await setupTest();

  network.use(
    http.get(`${SHOP_API_URL}/api/echo-cookie`, (info) =>
      HttpResponse.json({ echoed: info.request.headers.get('cookie')?.replaceAll('"', '') }),
    ),
  );

  await ctx.run('local', ['attach']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['http', 'request'], {
    path: '/api/echo-cookie',
    header: ['cookie: sid="planted-quoted-request-cookie"'],
  });

  const everything = [
    await ctx.readSinks(ctx.root),
    ctx.stdout(),
    JSON.stringify(result.envelope),
  ].join('\n');

  expect({
    leaked: everything.match(/planted-quoted-request-cookie/gu),
    kept: everything.includes('http.cookie.sid'),
  }).toStrictEqual({ leaked: null, kept: true });
});

test('it keeps the unquoted copy of a quoted set-cookie out of every sink when the body echoes it', async () => {
  const ctx = await setupTest();

  network.use(
    http.get(`${SHOP_API_URL}/api/login`, () =>
      HttpResponse.json(
        { echoed: 'planted-quoted-response-cookie' },
        { headers: { 'set-cookie': 'sid="planted-quoted-response-cookie"; Path=/' } },
      ),
    ),
  );

  await ctx.run('local', ['attach']);
  await ctx.run('local', ['doctor']);

  const result = await ctx.run('local', ['http', 'request'], { path: '/api/login' });

  const everything = [
    await ctx.readSinks(ctx.root),
    ctx.stdout(),
    JSON.stringify(result.envelope),
  ].join('\n');

  expect({
    leaked: everything.match(/planted-quoted-response-cookie/gu),
    kept: everything.includes('http.cookie.sid'),
  }).toStrictEqual({ leaked: null, kept: true });
});

test('it refuses an action post to a URL with a password on a read-only target without the password', async () => {
  const ctx = await setupTest();

  await ctx.run('prod', ['attach']);
  await ctx.run('prod', ['doctor']);

  const result = await ctx.run('prod', ['action', 'post-to'], {
    path: '//visitor:planted-url-pass@shop.example/',
  });

  const everything = [
    await ctx.readSinks(ctx.root),
    ctx.stdout(),
    JSON.stringify(result.envelope),
  ].join('\n');

  expect({
    leaked: everything.match(/planted-url-pass/gu),
    code: result.envelope.error?.code,
  }).toStrictEqual({ leaked: null, code: 'usage' });
});

test('it sends to the default endpoint with the session when no flag is given', async () => {
  const ctx = await setupTest();

  await ctx.runRouted('multi', ['attach']);
  await ctx.runRouted('multi', ['doctor']);

  ctx.routed.splice(0);

  await ctx.runRouted('multi', ['http', 'request'], { path: '/api/cart' });

  expect(ctx.routed).toStrictEqual([
    { url: `${SHOP_API_URL}/api/cart`, route: { endpoint: 'web', auth: true }, session: 'on' },
  ]);
});

test('it sends --no-auth to the default endpoint without the session', async () => {
  const ctx = await setupTest();

  await ctx.runRouted('multi', ['attach']);
  await ctx.runRouted('multi', ['doctor']);

  ctx.routed.splice(0);

  await ctx.runRouted('multi', ['http', 'request'], { path: '/api/cart', auth: false });

  expect(ctx.routed).toStrictEqual([
    { url: `${SHOP_API_URL}/api/cart`, route: { endpoint: 'web', auth: false }, session: null },
  ]);
});

test('it sends --endpoint to a named endpoint with the session', async () => {
  const ctx = await setupTest();

  await ctx.runRouted('multi', ['attach']);
  await ctx.runRouted('multi', ['doctor']);

  ctx.routed.splice(0);

  const result = await ctx.runRouted('multi', ['http', 'request'], {
    path: '/api/users',
    endpoint: 'admin',
  });

  expect({
    json: result.envelope.data,
    routed: ctx.routed,
  }).toStrictEqual({
    json: expect.objectContaining({ json: { method: 'GET', path: '/api/users', app: 'admin' } }),
    routed: [
      {
        url: `${ADMIN_API_URL}/api/users`,
        route: { endpoint: 'admin', auth: true },
        session: 'on',
      },
    ],
  });
});

test('it sends --endpoint with --no-auth to a named endpoint without the session', async () => {
  const ctx = await setupTest();

  await ctx.runRouted('multi', ['attach']);
  await ctx.runRouted('multi', ['doctor']);

  ctx.routed.splice(0);

  await ctx.runRouted('multi', ['http', 'request'], {
    path: '/api/users',
    endpoint: 'admin',
    auth: false,
  });

  expect(ctx.routed).toStrictEqual([
    { url: `${ADMIN_API_URL}/api/users`, route: { endpoint: 'admin', auth: false }, session: null },
  ]);
});

test('it accepts the default endpoint by name', async () => {
  const ctx = await setupTest();

  await ctx.runRouted('multi', ['attach']);
  await ctx.runRouted('multi', ['doctor']);

  ctx.routed.splice(0);

  await ctx.runRouted('multi', ['http', 'request'], { path: '/api/cart', endpoint: 'web' });

  expect(ctx.routed.map((call) => call.route)).toStrictEqual([{ endpoint: 'web', auth: true }]);
});

test('it refuses an unknown endpoint with a usage error that lists the names, and sends nothing', async () => {
  const ctx = await setupTest();

  await ctx.runRouted('multi', ['attach']);
  await ctx.runRouted('multi', ['doctor']);

  ctx.routed.splice(0);

  const result = await ctx.runRouted('multi', ['http', 'request'], {
    path: '/api/cart',
    endpoint: 'billing',
  });

  expect({
    exitCode: result.exitCode,
    error: result.envelope.error,
    routed: ctx.routed,
  }).toStrictEqual({
    exitCode: 2,
    error: {
      code: 'usage',
      message: 'Target multi has no http endpoint billing.',
      hint: 'Name one of: web, admin.',
    },
    routed: [],
  });
});

test('it sends --endpoint to an endpoint that only the target names', async () => {
  const ctx = await setupTest();

  await ctx.runRouted('target-only', ['attach']);
  await ctx.runRouted('target-only', ['doctor']);

  ctx.routed.splice(0);

  const result = await ctx.runRouted('target-only', ['http', 'request'], {
    path: '/api/users',
    endpoint: 'admin',
  });

  expect({ exitCode: result.exitCode, routed: ctx.routed }).toStrictEqual({
    exitCode: 0,
    routed: [
      {
        url: `${ADMIN_API_URL}/api/users`,
        route: { endpoint: 'admin', auth: true },
        session: 'on',
      },
    ],
  });
});

test('it checks an endpoint that only the target names at the default health path', async () => {
  const ctx = await setupTest();

  await ctx.runRouted('target-only', ['attach']);
  await ctx.runRouted('target-only', ['doctor']);

  expect(ctx.routed).toStrictEqual([
    { url: `${SHOP_API_URL}/`, route: { endpoint: 'web', auth: true }, session: 'on' },
    { url: `${ADMIN_API_URL}/`, route: { endpoint: 'admin', auth: true }, session: 'on' },
  ]);
});

test('it applies baseURL to the default endpoint only', async () => {
  const ctx = await setupTest();

  await ctx.runRouted('based', ['attach']);
  await ctx.runRouted('based', ['doctor']);

  ctx.routed.splice(0);

  await ctx.runRouted('based', ['http', 'request'], { path: '/api/cart' });
  await ctx.runRouted('based', ['http', 'request'], { path: '/api/users', endpoint: 'admin' });

  expect(ctx.routed.map((call) => call.url)).toStrictEqual([
    `${SHOP_API_URL}/api/cart`,
    `${ADMIN_API_URL}/api/users`,
  ]);
});

test('it grants a write on the default endpoint only to a grant with no endpoint', async () => {
  const ctx = await setupTest();

  await ctx.run('multi-prod', ['attach']);
  await ctx.run('multi-prod', ['doctor']);

  shopRequests.splice(0);

  const granted = await ctx.run('multi-prod', ['http', 'request'], {
    method: 'POST',
    path: '/api/search',
  });

  const onAdmin = await ctx.run('multi-prod', ['http', 'request'], {
    method: 'POST',
    path: '/api/search',
    endpoint: 'admin',
  });

  expect({
    granted: granted.exitCode,
    onAdmin: onAdmin.envelope.error?.code,
    requests: shopRequests,
  }).toStrictEqual({ granted: 0, onAdmin: 'read-only', requests: ['POST /api/search'] });
});

test('it grants a write on a named endpoint only to a grant that names it', async () => {
  const ctx = await setupTest();

  await ctx.run('multi-prod', ['attach']);
  await ctx.run('multi-prod', ['doctor']);

  shopRequests.splice(0);

  const granted = await ctx.run('multi-prod', ['http', 'request'], {
    method: 'POST',
    path: '/api/audit',
    endpoint: 'admin',
  });

  const onDefault = await ctx.run('multi-prod', ['http', 'request'], {
    method: 'POST',
    path: '/api/audit',
  });

  expect({
    granted: granted.exitCode,
    onDefault: onDefault.envelope.error?.code,
    requests: shopRequests,
  }).toStrictEqual({ granted: 0, onDefault: 'read-only', requests: ['POST admin /api/audit'] });
});

test('it checks every endpoint at its own health path, with the session unless healthAuth is false', async () => {
  const ctx = await setupTest();

  await ctx.runRouted('multi', ['attach']);

  const result = await ctx.runRouted('multi', ['doctor']);

  expect({ passed: result.envelope.data, routed: ctx.routed }).toStrictEqual({
    passed: expect.objectContaining({ passed: true }),
    routed: [
      { url: `${SHOP_API_URL}/`, route: { endpoint: 'web', auth: true }, session: 'on' },
      {
        url: `${ADMIN_API_URL}/api/health`,
        route: { endpoint: 'admin', auth: false },
        session: null,
      },
    ],
  });
});

test('it leaves an endpoint that is not an http URL out of the doctor', async () => {
  const ctx = await setupTest();

  await ctx.run('multi', ['attach']);

  const result = await ctx.run('multi', ['doctor']);

  expect(result.envelope.data).toStrictEqual({
    passed: true,
    results: [expect.objectContaining({ name: 'http.reachable', status: 'passed' })],
  });
});

test('it refuses a request to an endpoint that is not an http URL', async () => {
  const ctx = await setupTest();

  await ctx.run('multi', ['attach']);
  await ctx.run('multi', ['doctor']);

  const result = await ctx.run('multi', ['http', 'request'], { path: '/', endpoint: 'db' });

  expect(result.envelope.error).toStrictEqual(
    expect.objectContaining({ code: 'usage', message: 'Target multi has no http endpoint db.' }),
  );
});

test('it names a named endpoint in the doctor failure', async () => {
  const ctx = await setupTest();

  network.use(
    http.all(`${ADMIN_API_URL}/api/health`, () => HttpResponse.json({}, { status: 503 })),
  );

  await ctx.run('multi', ['attach']);

  const result = await ctx.run('multi', ['doctor']);

  expect(result.envelope.data).toStrictEqual({
    passed: false,
    results: [
      {
        name: 'http.reachable',
        status: 'failed',
        durationMs: expect.any(Number),
        code: 'check-failed',
        message: 'GET /api/health on endpoint admin answered 503.',
      },
    ],
  });
});

test('it names a named endpoint in the doctor failure when its transport throws', async () => {
  const ctx = await setupTest();

  network.use(http.all(`${ADMIN_API_URL}/api/health`, () => HttpResponse.error()));

  await ctx.run('multi', ['attach']);

  const result = await ctx.run('multi', ['doctor']);

  expect(result.envelope.data).toStrictEqual({
    passed: false,
    results: [
      expect.objectContaining({
        name: 'http.reachable',
        status: 'failed',
        code: 'environment',
        message: expect.stringContaining('(endpoint admin)'),
      }),
    ],
  });
});

test('it refuses --no-auth for a two-parameter transport before it sends anything', async () => {
  const ctx = await setupTest();

  await ctx.runTwoParam('local', ['attach']);
  await ctx.runTwoParam('local', ['doctor']);

  ctx.twoParamCalls.splice(0);
  shopRequests.splice(0);

  const result = await ctx.runTwoParam('local', ['http', 'request'], {
    path: '/api/cart',
    auth: false,
  });

  expect({
    exitCode: result.exitCode,
    code: result.envelope.error?.code,
    hint: result.envelope.error?.hint,
    calls: ctx.twoParamCalls,
    requests: shopRequests,
  }).toStrictEqual({
    exitCode: 2,
    code: 'usage',
    hint: expect.stringContaining('third parameter'),
    calls: [],
    requests: [],
  });
});

test('it refuses a two-parameter transport when a healthAuth is false, at the doctor', async () => {
  const ctx = await setupTest();

  await ctx.runTwoParam('public', ['attach']);

  const result = await ctx.runTwoParam('public', ['doctor']);

  expect({ data: result.envelope.data, calls: ctx.twoParamCalls }).toStrictEqual({
    data: {
      passed: false,
      results: [
        expect.objectContaining({ name: 'http.reachable', status: 'failed', code: 'usage' }),
      ],
    },
    calls: [],
  });
});

test('it still sends with a two-parameter transport when nothing leaves the session off', async () => {
  const ctx = await setupTest();

  await ctx.runTwoParam('local', ['attach']);
  await ctx.runTwoParam('local', ['doctor']);

  ctx.twoParamCalls.splice(0);
  shopRequests.splice(0);

  const result = await ctx.runTwoParam('local', ['http', 'request'], { path: '/api/cart' });

  expect({ exitCode: result.exitCode, calls: ctx.twoParamCalls }).toStrictEqual({
    exitCode: 0,
    calls: [`${SHOP_API_URL}/api/cart`],
  });
});

test('it records the endpoint and the session choice in each request evidence', async () => {
  const ctx = await setupTest();

  await ctx.runRouted('multi', ['attach']);
  await ctx.runRouted('multi', ['doctor']);

  ctx.routed.splice(0);

  const result = await ctx.runRouted('multi', ['http', 'request'], {
    path: '/api/users',
    endpoint: 'admin',
    auth: false,
  });

  const evidence = await ctx.readRoutedEvidence(result.envelope.evidence[0]?.path ?? '');

  expect(evidence).toStrictEqual({
    endpoint: 'admin',
    auth: false,
    request: expect.objectContaining({ url: `${ADMIN_API_URL}/api/users` }),
    response: expect.objectContaining({ status: 200 }),
  });
});
