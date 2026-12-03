<div align="center">
  <h1>wringer</h1>

  <p>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  </p>

  <p>
    <a href="./docs/README.md">Documentation</a>
  </p>
</div>

A verification framework that each repo wraps in its own CLI.

With wringer, a coding agent drives a repo's real app one way and keeps the evidence of what it
checked. The agent runs each changed feature's journey through the repo's verify CLI, records a
verdict, and publishes a report into the PR description. CI runs the gate, which fails a PR whose
changed feature has no verdict. Look up journey, verdict, gate and every other term the docs use in
the [terms](./docs/reference/terms.md) page. Each repo builds its verify CLI from the `@wringer/*`
packages, which this Bun workspace publishes to npm.

## A report

The report sits in the PR description under `## Verification`.

Each changed feature gets one line. A verified feature is a collapsed section whose summary reads
`✅ checkout · 6 commands · 4 s · local`, and that opens to a table of its commands, results and
evidence. A stale feature gets the same section, marked as verified at an earlier state. A feature
with no verdict gets a line that says how to fix it. The unchanged features share one paragraph.
When the report is too long for the description, wringer drops the step data first, and the report
says so.

## Packages

- [`@wringer/core`](./packages/core/README.md): the typed registry, the JSON envelope, the error
  codes, read-only targets, the run supervisor, the run state and the fingerprint.
- [`@wringer/gunshi`](./packages/gunshi/README.md): turns a registry into the repo's verify CLI.
- [`@wringer/http`](./packages/http/README.md): requests to the target's app.
- [`@wringer/db`](./packages/db/README.md): SQL on the target's SQLite or Postgres database.
- [`@wringer/stream`](./packages/stream/README.md): the target's logs, recorded for the run and read
  from a cursor.
- [`@wringer/browser`](./packages/browser/README.md): a page of the target's app in a headless
  browser.
- [`@wringer/terminal`](./packages/terminal/README.md): a text program, read from its screen.
- [`@wringer/mcp`](./packages/mcp/README.md): the tools of an MCP server.

## Add wringer to your repo

1. Install the packages, and zod, which the verify registry declares its schemas with:

   ```bash
   bun add --dev --exact @wringer/core @wringer/gunshi zod
   ```

2. Ask your coding agent to add a verify CLI to the repo, following the guide that this command
   prints. The guide ships in `@wringer/gunshi`, so it matches the version you installed:

   ```bash
   bunx wringer-gunshi guide
   ```

   Expect: the `@wringer/gunshi` version and the list of topics.
   `bunx wringer-gunshi guide overview` prints where to start.

For more on the guide, see [Guide](./packages/gunshi/README.md#guide) in the gunshi README.

## Work on wringer

```bash
bun install
```

## Checks

```bash
bun run check
```

`bun run check` runs the audit, the static checks, the unit tests, the browser tests and the Docker
tests. `bun run test` leaves out the `*.browser.test.ts` and `*.docker.test.ts` files.
`bun run test:browser` runs the browser tests in a real headless Chromium, and `bun run test:docker`
runs the Docker tests against Postgres, sqlite3 and SSH containers.

On each pull request, CI runs the shared checks, which include the audit and the scan of the pull
request's commits for secrets, then each script that [`.github/ci.yml`](.github/ci.yml) lists: the
static checks and the unit tests. On each merge to `main`, and once a day, the `main` workflow runs
the same checks less the secret scan, then the browser tests, the Docker tests and a pack of each
package.

## Layout

- `packages/`: one folder for each `@wringer/*` package, and `packages/shop-example`, which never
  publishes. It holds an example shop app with its verify CLI, which `bun run verify:shop` runs, and
  wringer's own verify CLI, which `bun verify` runs. The browser tests drive the shop app through
  the shop CLI's registry with every driver package.
- `packages/gunshi/guide/`: the guide that adds a verify CLI to a repo, with the template files it
  copies. It ships in `@wringer/gunshi`, and the CLI prints it with `guide`.
- `docs/`: the terms, the design docs and the runbooks.
- `scripts/`: the scripts the git hooks, CI and the release run.
- `packages/shop-example/verify-shop/`: the `verify-shop` skill for driving the shop example with
  `bun run verify:shop`, with a feature file for each shop feature.
- `.agents/skills/`: the skills that [zgeoff/tools](https://github.com/zgeoff/tools) syncs, linked
  from `.claude/skills`. `.claude/hooks/` blocks an agent's edit until it loads the file's skill.
