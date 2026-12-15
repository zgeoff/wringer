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

- **[A guide that ships with it](https://github.com/zgeoff/wringer/blob/761579de/docs/reference/verify-cli.md#guide):**
  `guide` walks an agent through adding a verify CLI, a registry and a verify skill.
- **[lint](https://github.com/zgeoff/wringer/blob/761579de/docs/reference/verify-cli.md#lint):**
  checks each feature map and each command in the verify skill with no running app, so CI can run
  it.
- **[Output for agents and people](https://github.com/zgeoff/wringer/blob/761579de/docs/reference/verify-cli.md#behaviour):**
  JSON by default, `--human` for text, and `--brief` for one line.
- **No daemon to install:** the script starts itself again as the run's supervisor, and `down` or
  `detach` stops it.

## Documentation

Read [the verify CLI](https://github.com/zgeoff/wringer/blob/761579de/docs/reference/verify-cli.md)
for each flag and lint rule, and
[declared secret source](https://github.com/zgeoff/wringer/blob/761579de/docs/reference/declared-secret-source.md)
for the `env` option.
