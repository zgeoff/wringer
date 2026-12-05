<div align="center">
  <h1>@wringer/http</h1>

  <p>
    <a href="https://www.npmjs.com/package/@wringer/http"><img src="https://img.shields.io/npm/v/@wringer/http" alt="npm version"></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  </p>
</div>

**http** lets your agent call your app's API, keeps each exchange as evidence, and redacts the
secrets in it.

## Install

```bash
bun add @wringer/core @wringer/http
```

The package runs on [Bun](https://bun.sh) 1.3 or newer.

## Usage

Add the driver to the registry, then give each target its config:

```ts
import { createWringer, local } from '@wringer/core';
import { http } from '@wringer/http';

export const registry = createWringer({ name: 'shop' })
  .use(http({ timeoutMs: 10_000 }))
  .target('prod', {
    mode: 'attach',
    access: 'read-only',
    host: local(),
    endpoints: () => ({ web: 'https://shop.example' }),
    drivers: { http: () => ({ readOnly: { allow: [{ method: 'POST', path: '/api/search' }] } }) },
  })
  .build();
```

Once `attach` (or `up` on a launch target) starts a run and `doctor` passes, call the API from the
CLI:

```bash
bun verify http request --path /api/cart
bun verify http request --method POST --path /api/search --body '{"q":"tea"}'
bun verify http request --path /health --no-auth
```

Or from an action:

```ts
const response = await ctx.drivers.http.request({
  method: 'POST',
  path: '/api/search',
  json: { query: 'tea' },
});
```

## Features

- **[Redaction](../../docs/reference/http-driver.md#redaction):** tokens, cookies, keys and the body
  paths you name never reach evidence or an error.
- **[Read-only targets](../../docs/reference/http-driver.md#target-config):** a read-only target
  sends only GET, HEAD and OPTIONS, plus the methods and paths it grants.
- **[Named endpoints](../../docs/reference/http-endpoints.md):** send a request to another endpoint,
  with or without the session.
- **Your own transport:** pass `transport` to send each request through something other than
  `fetch`.

## Documentation

Read [the http driver](../../docs/reference/http-driver.md) for the target config and the redaction
lists.
