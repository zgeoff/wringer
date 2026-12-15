<div align="center">
  <h1>@wringer/browser</h1>

  <p>
    <a href="https://www.npmjs.com/package/@wringer/browser"><img src="https://img.shields.io/npm/v/@wringer/browser" alt="npm version"></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  </p>
</div>

**browser** lets your agent drive your app in a headless Chromium: open a page, read it as an
accessibility tree, click, type and screenshot, with the browser kept open between commands.

## Install

```bash
bun add @wringer/core @wringer/browser playwright-core
```

List `playwright-core` 1.64 or newer. When its Chromium headless shell build is missing, `up` prints
a `browser-install` event and installs it with that copy's CLI, in `PLAYWRIGHT_BROWSERS_PATH` when
set. Pass `executablePath` to launch your own Chromium. `@wringer/browser` needs Bun 1.3 or newer.

## Usage

```ts
import { browser } from '@wringer/browser';
import { createWringer, local } from '@wringer/core';

export const registry = createWringer({ name: 'shop' })
  .use(browser({ actionTimeoutMs: 10_000 }))
  .target('prod', {
    mode: 'attach',
    access: 'read-only',
    host: local(),
    endpoints: () => ({ web: 'https://shop.example' }),
    drivers: { browser: () => ({ readOnly: { allow: [{ role: 'button', name: 'Search' }] } }) },
  })
  .build();
```

Once `attach` (or `up` on a launch target) starts a run and `doctor` passes, drive the page from the
CLI:

```bash
bun verify browser goto /cart
bun verify browser snapshot --until-text 'Your cart'
bun verify browser click --role button --name Search
bun verify browser screenshot
```

Or from an action:

```ts
await ctx.drivers.browser.goto({ path: '/cart' });
const page = await ctx.drivers.browser.snapshot();
```

## Features

- **[Snapshots with refs](../../docs/reference/browser-driver.md#snapshots-and-refs):** each element
  gets a ref such as `e5`, which a later click or type acts on.
- **[Locators](https://github.com/zgeoff/wringer/blob/761579de/docs/reference/browser-locators.md):**
  name an element by ref, role and name, label, or the text it shows.
- **[Tabs and downloads](../../docs/reference/browser-driver.md#tabs):** after a click, the driver
  switches to a new tab that stays open and reports any download URL.
- **[Read-only targets](../../docs/reference/browser-driver.md#read-only-targets):** every write is
  refused unless the target grants that element by role and name on a configured endpoint origin.
- **[Waits](https://github.com/zgeoff/wringer/blob/761579de/docs/reference/check-flags.md#waits):**
  `snapshot --until-text` waits for the page in place of a sleep.

## Documentation

Read [the browser driver](../../docs/reference/browser-driver.md) for refs, tabs and recovery. Run
`browser --help` for commands.
