<div align="center">
  <h1>@wringer/stream</h1>

  <p>
    <a href="https://www.npmjs.com/package/@wringer/stream"><img src="https://img.shields.io/npm/v/@wringer/stream" alt="npm version"></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  </p>
</div>

**stream** records your app's logs for the whole run, so your agent can read what the app logged
since its last step.

## Install

```bash
bun add @wringer/core @wringer/stream
```

The package runs on [Bun](https://bun.sh) 1.3 or newer.

## Usage

```ts
import { createWringer, ssh } from '@wringer/core';
import { stream } from '@wringer/stream';

export const registry = createWringer({ name: 'shop' })
  .use(stream({}))
  .target('staging', {
    mode: 'attach',
    access: 'read-only',
    host: ssh({ destination: 'deploy@staging.shop.example' }),
    drivers: {
      stream: () => ({
        sources: { jobs: { command: ['journalctl', '-f', '-u', 'shop-jobs', '-o', 'cat'] } },
      }),
    },
  })
  .build();
```

Read it from the CLI:

```bash
bun verify stream read jobs
```

Or from an action:

```ts
const { records, cursor, more } = await ctx.drivers.stream.read({ name: 'jobs' });
```

## Features

- **[Any source](../../docs/reference/stream-driver.md#sources):** follow a command's output on the
  target's host, or a file.
- **[Cursors](../../docs/reference/stream-driver.md#cursors):** a read returns only what was logged
  since `use`.
- **No lost lines:** the run fails as crashed when records go unwritten, and a source that stopped
  fails `stream.recording`.

## Documentation

Read [the stream driver](../../docs/reference/stream-driver.md) for each source and its limits.
