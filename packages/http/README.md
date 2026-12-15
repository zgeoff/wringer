<div align="center">
  <h1>@wringer/http</h1>

  <p>
    <a href="https://www.npmjs.com/package/@wringer/http"><img src="https://img.shields.io/npm/v/@wringer/http" alt="npm version"></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  </p>
</div>

With **http**, your agent can call your app's API and save redacted exchanges as evidence.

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

- **[Redaction](../../docs/reference/http-driver.md#redaction):** save redacted exchanges as
  evidence. The driver registers the secrets it finds in requests so Wringer can scrub errors.
- **[Read-only targets](../../docs/reference/http-driver.md#target-config):** a read-only target
  sends only GET, HEAD and OPTIONS, plus the methods and paths it grants.
- **[Named endpoints](../../docs/reference/http-driver.md):** send a request to another endpoint,
  with or without the session.
- **Your own transport:** pass `transport` to send each request through something other than
  `fetch`.

## Documentation

Read [the HTTP driver](../../docs/reference/http-driver.md) for endpoint setup and redaction.
