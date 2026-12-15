<div align="center">
  <h1>wringer</h1>

  <p>
    <a href="https://www.npmjs.com/package/@wringer/core"><img src="https://img.shields.io/npm/v/@wringer/core" alt="npm version"></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  </p>

  <p>
    <a href="./docs/README.md">Documentation</a> •
    <a href="https://github.com/zgeoff/wringer/blob/761579de/docs/reference/terms.md">Terms</a> •
    <a href="./packages/gunshi/guide/overview.md">Guide</a>
  </p>
</div>

Let your agents put their work through the **wringer** before calling it done.

They drive the real app through the repo's own verify CLI, keep the evidence, and post a report to
the pull request. The report holds what your agent says it checked, the warnings it got and the
commands it ran. You read it there. CI never reads a verdict, and never fails a pull request that
has none.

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
  .feature({ name: 'place-order', summary: 'Place an order from the shop page', area: 'Ordering' })
  .build();
```

### Drive a feature

Each feature has a map in the repo's verify skill: what it holds, how a user reaches it, and the
commands that drive it. Your agent reads the map, and drives what its change touches. In this repo,
`bun verify:shop` is the CLI of the [shop example](./packages/shop-example), and these lines drive
its `place-order` feature:

```bash
bun verify:shop up
bun verify:shop doctor
bun verify:shop use --feature place-order
bun verify:shop orders count
bun verify:shop browser goto /
bun verify:shop browser click --role button --name 'Place order'
bun verify:shop browser snapshot --until-text placed
bun verify:shop orders count
bun verify:shop done --checked 'The page placed an order, and the count grew by one.'
```

In your repo, the CLI takes the name of the script you give it, such as `bun verify`. Here,
`bun verify` drives wringer's own features.

### Read the report

Each feature's latest verdict gets a folded block under `## Verification` in the pull request, with
your agent's words, the warnings and the commands it ran:

```text
✅ place-order · checked at 3f9c2a1 · 5 commands · 2 s · local
```

## Features

- **[Six drivers](https://github.com/zgeoff/wringer/blob/761579de/docs/reference/terms.md#driver):** a browser, HTTP, a SQLite or Postgres
  database, logs, a terminal and an MCP server.
- **[The agent's claim](./docs/decisions/0004-wringer-helps-agents-check-their-own-work.md):** a
  verdict holds what the agent says it checked, beside the commands it ran.
- **[Maps, never scripts](https://github.com/zgeoff/wringer/blob/761579de/docs/reference/terms.md#map):** a feature file says how to drive a
  feature, and a check that must be exact stays in your tests.
- **[Warnings, never refusals](./docs/architecture/overview.md#command-results):** a command still runs
  when the doctor has not passed, and `doctor` and `done` say when the app is stale.
- **[Secrets stay out](./docs/architecture/secret-handling.md):** wringer scrubs known secrets from
  command output, text evidence and selected log fields, while raw app logs and screenshots can
  contain secrets.
- **[Hands off production](https://github.com/zgeoff/wringer/blob/761579de/docs/reference/terms.md#target):** a read-only target refuses every
  write, except the ones you grant it.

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
- `scripts/` holds the scripts that the git hooks, CI and the release run, and the script that
  measures a command's overhead.

## Documentation

Read [docs/](./docs/README.md) for the architecture, the decisions and the runbooks, and
[AGENTS.md](./AGENTS.md) for the checks and the rules for working in this repo.
