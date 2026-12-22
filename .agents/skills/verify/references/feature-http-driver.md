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
- damaged-response: a compressed response that was cut short, or that has extra bytes after its end,
  fails with `environment` and keeps no evidence.
- evidence: each request keeps one file as evidence, with credentials left out.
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
- The shop example never compresses a response. To check a compressed one, start the `demo` shop as
  "Drive this app" in `SKILL.md` says, then run a loopback proxy in front of it that compresses each
  response, and cuts one path short. Set `SHOP_DEMO_URL` to the proxy's address when you attach.
- To see the refusal on a read-only target, attach to `demo`, as "Drive this app" in `SKILL.md`
  says. Never send a write to an app you did not start.
