<div align="center">
  <h1>@wringer/core</h1>

  <p>
    <a href="https://www.npmjs.com/package/@wringer/core"><img src="https://img.shields.io/npm/v/@wringer/core" alt="npm version"></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  </p>

  <p>
    <a href="../../docs/README.md">Documentation</a> •
    <a href="https://github.com/zgeoff/wringer/blob/761579de/docs/reference/terms.md">Terms</a>
  </p>
</div>

**core** is the heart of wringer: declare your app's targets and features once, and get a verify CLI
that answers each command with one JSON envelope for your agent.

## Install

```bash
bun add @wringer/core
```

It runs on [Bun](https://bun.sh) 1.3 or newer.

## Usage

Build the
[registry](https://github.com/zgeoff/wringer/blob/761579de/docs/reference/terms.md#registry), then
hand it to a CLI adapter such as [`@wringer/gunshi`](../gunshi/README.md):

```ts
import { createWringer, local } from '@wringer/core';

export const registry = createWringer({ name: 'shop' })
  .target('local', {
    mode: 'launch',
    access: 'read-write',
    host: local(),
    launch: () => ({
      command: ['bun', 'run', 'dev'],
      ready: (line) => (line['event'] === 'listening' ? { web: 'http://127.0.0.1:3000' } : null),
    }),
  })
  .feature({ name: 'checkout', summary: 'Pay for the cart', area: 'Cart' })
  .secret('STRIPE_KEY')
  .build();
```

Define actions and checks in their own files, typed against your
[drivers](https://github.com/zgeoff/wringer/blob/761579de/docs/reference/terms.md#driver):

```ts
import { bindDrivers } from '@wringer/core';
import { http } from '@wringer/http';

// shop.defineAction, shop.defineCheck, shop.defineCommand and shop.defineTarget
const shop = bindDrivers([http({})]);
```

Read a command's envelope, the last line it prints in JSON mode, from another program:

```ts
import { envelopeSchema } from '@wringer/core';

const envelope = envelopeSchema.parse(JSON.parse(lastLine)); // { wringer: 2, ok, data, error, warnings, ... }
```

## Features

- **[Verdicts](../../docs/architecture/verification-records.md):** `done` records what the agent
  says it checked, with the commit and the commands it ran.
- **[Warnings](../../docs/architecture/overview.md#command-results):** commands that need the doctor
  still run and warn if it hasn't passed, and `doctor` and `done` warn about stale app code.
- **[A report](../../docs/architecture/publishing.md):** `publish` writes each feature's latest
  verdict into the pull request, with its evidence.
- **[Read-only targets](../../docs/architecture/target-access.md):** every driver refuses a write
  there with `read-only`, unless the target grants it.
- **[No leaked secrets](../../docs/architecture/secret-handling.md):** `.secret()` declares secrets
  to scrub from text evidence, the envelope and selected run log fields.
- **[Built-in commands](https://github.com/zgeoff/wringer/blob/761579de/docs/reference/terms.md#command):**
  `up`, `doctor`, `done`, `report` and `publish`. `up` or `attach` starts one supervisor process
  that owns every driver's background service, and on a launch target the app too.
- **[Local or remote](https://github.com/zgeoff/wringer/blob/761579de/docs/reference/core.md#hosts):**
  `local()` and `ssh()` hosts, each able to follow a long-running command line by line.
- **[Typed errors](https://github.com/zgeoff/wringer/blob/761579de/docs/reference/error-codes.md):**
  every failure carries an error code with its own exit code.

## Documentation

Read [the terms](https://github.com/zgeoff/wringer/blob/761579de/docs/reference/terms.md),
[the error codes](https://github.com/zgeoff/wringer/blob/761579de/docs/reference/error-codes.md) and
the [docs](../../docs/README.md).
