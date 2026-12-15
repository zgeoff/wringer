<div align="center">
  <h1>@wringer/terminal</h1>

  <p>
    <a href="https://www.npmjs.com/package/@wringer/terminal"><img src="https://img.shields.io/npm/v/@wringer/terminal" alt="npm version"></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  </p>
</div>

**terminal** lets your agent run your app's terminal programs, type into them and read their screen.

## Install

```bash
bun add @wringer/core @wringer/terminal
```

The package runs on [Bun](https://bun.sh) 1.4 or newer, which provides the pseudo-terminal.

## Usage

```ts
import { createWringer, local } from '@wringer/core';
import { terminal } from '@wringer/terminal';

export const registry = createWringer({ name: 'shop' })
  .use(terminal({ cols: 120, rows: 40 }))
  .target('local', {
    mode: 'attach',
    access: 'read-write',
    host: local(),
    drivers: {
      terminal: (ctx) => ({
        programs: {
          tui: {
            command: ['bun', 'src/cli.ts', 'tui'],
            env: { SHOP_HOME: ctx.run.paths.directory },
            cwd: '.',
          },
        },
      }),
    },
  })
  .build();
```

Once `attach` (or `up` on a launch target) starts a run and `doctor` passes, drive a program from
the CLI:

```bash
bun verify terminal start tui
bun verify terminal wait --text 'Orders'
bun verify terminal press Down Enter
bun verify terminal type --secret-env SHOP_PASSWORD
bun verify terminal screen
bun verify terminal stop
```

## Features

- **[A real screen](../../docs/reference/terminal-driver.md#screen-engine):** the screen comes from
  libghostty-vt, so `screen` shows what a person would see.
- **[Waits](https://github.com/zgeoff/wringer/blob/761579de/docs/reference/check-flags.md#waits):** `wait --text` or `--regex` waits for the
  screen in place of a sleep.
- **[Typed secrets](../../docs/reference/terminal-driver.md#secrets):** `--secret-env` types a
  variable's value and redacts it from the screen and the evidence, while the raw session log
  records unredacted program output.
- **[Read-only targets](../../docs/reference/terminal-driver.md#read-only-targets):** a read-only
  target can watch a program, but never start one or send it keys.

## Documentation

Read [the terminal driver](../../docs/reference/terminal-driver.md) for every command.
