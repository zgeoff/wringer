<div align="center">
  <h1>wringer</h1>

  <p>
    <a href="https://www.npmjs.com/package/@wringer/core"><img src="https://img.shields.io/npm/v/@wringer/core" alt="npm version"></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  </p>

  <p>
    <a href="./docs/README.md">Documentation</a> •
    <a href="./docs/reference/terms.md">Terms</a> •
    <a href="./packages/gunshi/guide/overview.md">Guide</a>
  </p>
</div>

Let your agents put their work through the **wringer** before calling it done.

Your coding agent drives the real app through the repo's own verify CLI, keeps the evidence, and
posts it to the pull request. CI fails a pull request whose changed feature has no verdict.

## Install

```bash
bun add --dev --exact @wringer/core @wringer/gunshi zod
bunx wringer-gunshi guide
```

Then ask your coding agent to add a verify CLI, following the guide.

## Usage

### Describe your app

```ts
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
  .build();
```

### Walk a journey

```bash
bun verify use --feature place-order
BEFORE=$(bun verify orders count --get orders)

bun verify browser goto /
bun verify browser click --role button --name 'Place order'
bun verify judge 'The page heading reads "Order <id> placed", with an order ID in place of <id>.'
bun verify orders count --expect-data "{\"orders\":$((BEFORE + 1))}"
```

### Read the report

Each changed feature gets a line under `## Verification` in the pull request:

```text
✅ checkout · 6 commands · 4 s · local
```

## Features

- **[Six drivers](./docs/reference/terms.md#driver):** a browser, HTTP, a SQLite or Postgres
  database, logs, a terminal and an MCP server.
- **[A verdict per feature](./docs/decisions/0001-fingerprint-each-feature-separately.md):** a
  change to one feature leaves the others' verdicts standing.
- **[Stale isn't failed](./docs/decisions/0003-the-gate-passes-a-stale-verdict.md):** the gate
  passes a verdict from an earlier commit, and the report says so.
- **[Journeys are bash](./docs/decisions/0002-a-journey-is-a-bash-script.md):** a journey is one
  script that stops at the first failing command.
- **[Secrets stay out](./docs/architecture/redaction.md):** wringer scrubs secrets from the
  evidence, the output and the logs before anything uploads.
- **[Hands off production](./docs/reference/terms.md#target):** a read-only target refuses every
  write.

## Packages

[`@wringer/core`](./packages/core/README.md) holds the registry, and
[`@wringer/gunshi`](./packages/gunshi/README.md) turns it into a CLI. The drivers are
[`browser`](./packages/browser/README.md), [`http`](./packages/http/README.md),
[`db`](./packages/db/README.md), [`stream`](./packages/stream/README.md),
[`terminal`](./packages/terminal/README.md) and [`mcp`](./packages/mcp/README.md).

## Layout

- `packages/` holds one folder for each `@wringer/*` package, and `packages/shop-example`, a shop
  app with its own verify CLI that wringer tests itself against.
- `packages/gunshi/guide/` holds the guide that adds a verify CLI to a repo.
- `docs/` holds the terms, the architecture, the decisions and the runbooks.
- `scripts/` holds the scripts that the git hooks, CI and the release run.

## Documentation

Read [docs/](./docs/README.md) for the architecture, the decisions and the runbooks, and
[AGENTS.md](./AGENTS.md) for the checks and the rules for working in this repo.
