<div align="center">
  <h1>@wringer/core</h1>

  <p>
    <a href="https://www.npmjs.com/package/@wringer/core"><img src="https://img.shields.io/npm/v/@wringer/core" alt="npm version"></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  </p>

  <p>
    <a href="../../docs/README.md">Documentation</a> •
    <a href="../../docs/reference/terms.md">Terms</a>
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

Build the [registry](../../docs/reference/terms.md#registry), then hand it to a CLI adapter such as
[`@wringer/gunshi`](../gunshi/README.md):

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
  .feature({ name: 'checkout', summary: 'Pay for the cart', entries: ['src/checkout/index.ts'] })
  .ignore('docs/**', '**/*.md', '**/*.test.ts')
  .secret('STRIPE_KEY')
  .build();
```

Define actions and checks in their own files, typed against your
[drivers](../../docs/reference/terms.md#driver):

```ts
import { bindDrivers } from '@wringer/core';
import { http } from '@wringer/http';

// shop.defineAction, shop.defineCheck, shop.defineCommand and shop.defineTarget
const shop = bindDrivers([http({})]);
```

Read a command's envelope, the last line it prints in JSON mode, from another program:

```ts
import { envelopeSchema } from '@wringer/core';

const envelope = envelopeSchema.parse(JSON.parse(lastLine)); // { wringer: 1, ok, data, error, ... }
```

## Features

- **[Verdicts that stick](../../docs/architecture/verdicts.md#change-facts):** `done` records a
  verdict at the feature's [fingerprint](../../docs/reference/terms.md#fingerprint), so an edit to
  files outside the feature leaves it standing.
- **[A gate](../../docs/reference/terms.md#gate):** `gate` fails a pull request whose changed
  feature has no verdict, and `report` names each changed path that no feature, shared glob or
  ignore glob covers, renames aside.
- **[Precise features](../../docs/architecture/verdicts.md#a-features-files):** `entries` follow
  imports, `extra` adds globs, and `.ignore()` and `.shared()` say what counts as a change.
- **[Read-only targets](../../docs/reference/core.md#read-only-targets):** every driver refuses a
  write there with `read-only`, unless the target grants it.
- **[No leaked secrets](../../docs/reference/core.md#secrets):** `.secret()` scrubs each value from
  text evidence, the envelope and the run log.
- **[Built-in commands](../../docs/reference/check-flags.md#judge):** `up`, `doctor`, `done`,
  `report`, `gate` and `judge`. `up` starts one supervisor process that owns the app and every
  driver.
- **[Local or remote](../../docs/reference/core.md#hosts):** `local()` and `ssh()` hosts, each able
  to follow a long-running command line by line.
- **[Typed errors](../../docs/reference/error-codes.md):** every failure carries an error code with
  its own exit code.

## Documentation

Read [the terms](../../docs/reference/terms.md),
[the error codes](../../docs/reference/error-codes.md) and the [docs](../../docs/README.md).
