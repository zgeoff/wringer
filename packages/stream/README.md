<div align="center">
  <h1>@wringer/stream</h1>

  <p>
    <a href="https://www.npmjs.com/package/@wringer/stream"><img src="https://img.shields.io/npm/v/@wringer/stream" alt="npm version"></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  </p>
</div>

Your agent can use **stream** to read your app's logs from a cursor. The driver records logs for the
run.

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

Once `attach` (or `up` on a launch target) starts a run and `doctor` passes, read a stream from the
CLI:

```bash
bun verify stream read jobs
```

Or from an action:

```ts
const read = await ctx.drivers.stream.read({ name: 'jobs' }); // { records, cursor, more }
```

## Features

- **[Any source](../../docs/reference/stream-driver.md#sources):** follow a command's output on the
  target's host, or a file.
- **[Cursors](../../docs/reference/stream-driver.md#cursors):** pass a cursor to start a read there.
  Without a cursor, you read from the mark that `use` set for the current run, or from zero if the
  run has no mark.
- **[Counted drops](../../docs/reference/stream-driver.md#sources):** when a source logs faster than
  the disk takes it, the recorder drops lines and records how many.

## Documentation

Read [the stream driver](../../docs/reference/stream-driver.md) for choosing a source and finding
missing lines. Run `stream read --help` for options.
