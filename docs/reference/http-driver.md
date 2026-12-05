# The http driver

An action calls `ctx.drivers.http.request({ method, path, headers, json })`. The CLI adds
`http request --path /api/cart`, which takes the JSON body as `--body`, because the CLI's `--json`
picks the output. It also adds the doctor check `http.reachable`. A JSON body on a GET or HEAD
request fails with a usage error before the driver sends it.

`http()` takes `timeoutMs`, 30 seconds by default, and `transport`, a function of a `URL`, its
`RequestInit` and, when it declares a third parameter, the request's route, that returns a promise
of a `Response`. The driver sends each request through `transport`, which is `fetch` unless the repo
passes its own.

## Redaction

The driver redacts each exchange before it leaves: in the evidence file, in the `http request`
command's data and in every error message. An action or a check still gets the real response.

- Headers: `authorization`, `proxy-authorization`, `cookie`, `set-cookie`, `x-api-key`,
  `cf-access-jwt-assertion`, and any header whose name holds `token`, `secret`, `apikey` or
  `api-key`, `session` or `passw`. Each cookie keeps its name and loses its value.
- Query parameters: `token`, `access_token`, `id_token`, `api_key`, `apikey`, `key`, `secret`,
  `password`, `sig` and `code`.
- JSON body paths, in the request and the response, that the repo names.

```ts
http({
  redact: {
    headers: ['x-shop-session'], // added to the default list, any case
    query: ['signature'], // added to the default list
    bodyPaths: ['$.customer.card', '$.items[*].coupon'], // `$`, then `.name` or `[*]` steps
  },
});
```

Each value it redacts joins core's secret set, so a copy of it anywhere else in a run is scrubbed
too. A request that sets `evidence: false` writes no evidence file. The driver refuses a request
whose URL holds a username or a password: send credentials as a header.

## Target config

| Field        | Default | Meaning                                                        |
| ------------ | ------- | -------------------------------------------------------------- |
| `endpoint`   | `web`   | The run endpoint whose URL the paths join.                     |
| `baseURL`    | none    | A URL to use in place of the endpoint.                         |
| `healthPath` | `/`     | The path the doctor checks; a 5xx answer fails the check.      |
| `healthAuth` | `true`  | Whether the doctor sends the session to the endpoint.          |
| `endpoints`  | none    | Named endpoints, each with its own `healthPath`, `healthAuth`. |
| `readOnly`   | none    | `allow`: the method and path globs a read-only target runs.    |

GET, HEAD and OPTIONS are reads. A read-only target refuses any other method with exit code 3 and
the target's hint, unless `readOnly.allow` lists that method and path. The driver sends each request
with `redirect: 'manual'`, so `fetch` returns the 3xx response and a granted request never reaches a
path the target did not grant. A transport of your own must honour `redirect: 'manual'` too.

## Endpoints and requests without the session

`http request --endpoint <name>` picks a named endpoint, and `--no-auth` sends the request without
the session. A transport that declares three parameters, `(url, init, route)`, learns each request's
`route.endpoint` and `route.auth`. The driver refuses a transport of your own with fewer parameters
for a request that leaves the session off, and counts parameters with `Function.length`, so rest
parameters and a default on the third parameter count short. [HTTP endpoints](./http-endpoints.md)
holds the details.
