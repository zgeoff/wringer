# http-driver

The http driver, `@wringer/http`, sends one HTTP request to the app, returns the response, and keeps
it as evidence.

## Sub-features

- request: `http request` sends a request to a path of the app, with `GET` unless `--method` names
  another method.
- response: the data holds the `status`, the `headers`, the `body` as text, and `json` when the body
  is JSON.
- any-status: a response with an error status, such as 404, still returns `ok: true`. The status is
  in the data.
- damaged-response: when a compressed response was cut short or damaged, or has extra bytes after
  its end, the request fails with `environment` and the driver keeps no evidence. Can't be driven:
  the shop example never compresses a response.
- evidence: the driver keeps one file as evidence for each request that returns `ok: true`, with
  credentials left out.
- read-only: on a read-only target, the driver refuses a method that writes, with `read-only`.

## How a user reaches it

- An agent runs `bun verify http request` in a run. The shop example serves `GET /api/orders`, which
  lists the orders, and `POST /api/orders`, which places one.

## How to drive it

```wringer
bun verify http request --path /api/orders
bun verify http request --method POST --path /api/orders
bun verify http request --path /api/missing
bun verify orders count
```

- `orders count` reads the number of stored orders from the database, to show that a `POST` reached
  the app.
- `bun verify http request --help` lists the flags for headers, a query and a body.

## Gotchas

- `bun verify action place-order` sends the same `POST` through the driver's client. Use
  `http request` itself when your change touches the command.
- When your change touches how the driver decodes a compressed response, name that path in
  `--not-reached`, and send a `GET` to the shop's API to check an uncompressed one. Run the driver's
  own tests, `bun run test packages/http/src/http.test.ts`, for the compressed ones.
- To see the refusal on a read-only target, attach to `demo`, as "Drive this app" in `SKILL.md`
  says. Never send a write to an app you did not start, because the write changes data that isn't
  yours.
