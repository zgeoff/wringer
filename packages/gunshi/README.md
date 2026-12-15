<div align="center">
  <h1>@wringer/gunshi</h1>

  <p>
    <a href="https://www.npmjs.com/package/@wringer/gunshi"><img src="https://img.shields.io/npm/v/@wringer/gunshi" alt="npm version"></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  </p>
</div>

**gunshi** turns your wringer registry into your repo's verify CLI.

## Install

```bash
bun add @wringer/core @wringer/gunshi
```

The package runs on [Bun](https://bun.sh) 1.3 or newer.

## Usage

Call `runVerify` from the repo's verify script with the registry that `@wringer/core` builds:

```ts
import { runVerify } from '@wringer/gunshi';
import { registry } from './registry.ts';

await runVerify(registry, { skill: '.claude/skills/verify' });
```

Run it:

```bash
bun verify.ts up
bun verify.ts doctor
bun verify.ts done --feature checkout --checked 'The cart took a payment.'
bun verify.ts lint
```

New to wringer? Print the setup guide for the installed version:

```bash
bunx --package @wringer/gunshi wringer-gunshi guide overview
```

## Features

- **[Setup guide](./guide/overview.md#topics):** agents can use `guide` to add a verify CLI, a
  registry and a verify skill.
- **[lint](./guide/maintain.md#wire-lint-into-ci):** run `lint` in CI without starting the app. It
  checks each feature map and each command in the verify skill.
- **[Output formats](#documentation):** commands print JSON by default. Use `--human` for text or
  `--brief` for one line.
- **No daemon to install:** the script starts itself again as the run's supervisor, and `down` or
  `detach` stops it.

## Documentation

Run a command with `--help` for its flags. Read [Maintain](./guide/maintain.md) for lint and
[Secret handling](../../docs/architecture/secret-handling.md#the-runs-secrets-file) for `env`.
