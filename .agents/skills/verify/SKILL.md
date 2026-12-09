---
name: verify
description:
  'Checks a change to a wringer package by driving its feature through the real verify CLI against
  the shop example app with `bun verify`, and records the verdict. Load it before you check a change
  to a `@wringer/*` package, drive a feature, or put the verdicts in a PR.'
metadata:
  wringer-template: 'sha256:59f6e4e13a21'
  wringer-command: bun verify
---

# Verify wringer

Use `bun verify` to start the shop example app, drive what your change touches through the real CLI,
and record a verdict of what you checked. Publish the report to the PR as
[Publish](references/publish.md) says, and hand back its link and each feature you could not check,
or the blocker that stopped you before `publish`.

## Key rules

- [Check a change](#check-a-change): drive what your change touches, `done`, then publish.
- [What counts as proof](#what-counts-as-proof): the user's path, with trigger and end state.
- [Drive this app](#drive-this-app): this repo's conventions and baseline.
- [Write a map](#write-a-map): four sections, and one line for each sub-feature.
- [Keep the map true](#keep-the-map-true): fix a wrong map in the same PR, assert no exact output,
  and follow the item you created.
- [Read the envelope](#read-the-envelope): branch on `error.code`.
- [Targets](#targets): check a change on `local`.
- [Commands](#commands): `bun verify --help` lists every command.

## References

- [Features](references/features.md): to find the feature your change touches, by area.
- [When it goes wrong](references/when-it-goes-wrong.md): when a command fails, a feature misbehaves
  or `done` warns, and what to write in a verdict.
- [Publish](references/publish.md): to write the report into the PR, with the upload token.
- [Edit the skill](references/edit-the-skill.md): before you edit this skill, a map or the registry.

## Check a change

A feature file is a map, with no steps to run in order. Decide what your change needs checked, and
drive that. When anything goes wrong, read [When it goes wrong](references/when-it-goes-wrong.md).

1. In [Features](references/features.md), find each feature your change touches or your task names,
   and read its map. A driver package has its own feature. A change to `@wringer/core` touches
   `runs` or `verdicts`, and a change to `@wringer/gunshi` touches `cli`, `lint` or `guide`.
2. Run `bun verify use --target local`, then `bun verify up`. Run `bun verify doctor`. Expect:
   `data.passed: true`.
3. Take one feature at a time. Run `bun verify use --feature <feature>`, then drive each path your
   change can affect with the map's "How to drive it", from the repo root, and open each file in
   `evidence`.
4. Before the next feature, run
   `bun verify done --checked '<what you did, and what you then saw, in 1,000 characters or fewer>'`.
   Expect: `ok: true`, and no `warnings`.
5. Run `bun verify report --human`. Expect: a tick for each feature. Run `bun verify down`, so the
   app frees its memory before the push's git hook. Push, open the PR, and publish as
   [Publish](references/publish.md) says. Expect: `ok: true`. Publish again after each later commit.

## What counts as proof

Keep these rules in every check. A verdict is your claim that you kept them. Here the user is an
agent that runs a command of the CLI, and the page is that command's own output.

- Drive the path a user takes. Use a query command only to read the state of what you drove, before
  and after it.
- Run `use --feature` before you drive a feature, so its commands count towards its verdict.
- Run `doctor` before you drive: a check of a stale app proves nothing.
- Cover each way in, and the success, cancel, error, empty and reload paths the change can affect.
- Check an effect beyond the page, such as a stored row, a log line or a response.
- Show the trigger and the end state together, in `--checked` and its evidence.
- Count a stub or a fake only where the real outside system would stand, never in place of the app's
  own code, storage or path under test.
- When a path can't be reached, name it in `done` with what blocks it, and drive the closest path
  that can.

## Drive this app

These hold for every feature, so keep them here and out of each map.

<!-- repo: conventions -->

- Check each change on the shop example. Each run on `local` starts it on a new, empty database.
  `bun verify up` in a run keeps that run and its rows, and `bun verify up --restart` and
  `bun verify down` empty the database.
- `done` records a verdict only in a run. When a feature needs no app, such as `lint` or `guide`,
  start a run anyway for its verdict.

<!-- /repo -->

## Write a map

Write each map in this shape, and keep it about this short:

```markdown
# <feature>

<What the feature does for a user, in a sentence or two.>

## Sub-features

- <name>: <what exists, as a user sees it>
- <name>: <what exists>. Can't be driven: <what blocks it>.

## How a user reaches it

- <each way in, such as a page and the button to press>

## How to drive it

<The commands that drive it, in a `wringer` block, and what each one is for.>

## Gotchas

- <what misleads an agent that drives this feature>
```

## Keep the map true

- When a map disagrees with the app, or your change adds or changes behaviour, fix the map in the
  same pull request.
- Keep a map at the level of behaviour, and short enough to drive without reading the source. Split
  a file when one of its sections needs its own preconditions.
- When a feature needs another feature's setup, such as connecting an account, link that feature's
  map instead of copying its steps.
- Name what exists and what a user sees. Never assert an exact output, such as an exit code, a
  payload or a message's full text. Never use a command flag that fails on a mismatch, such as
  `--count`. Nothing checks a value in a map, so a map that asserts one is a test nobody runs. Put
  that check in the package's tests.
- To show a write happened, find the item your check created, and show its state before and after
  the trigger. Never compare a count with a baseline, because another check's write changes the
  count too.
- Mark each path the repo's commands can't drive with what blocks it, so the next agent names that
  path in `--not-reached` and drives the closest one.

## Read the envelope

Each command prints one JSON envelope as its last line, or text with `--human`. Read `ok`, then
`data` on success, or `error.code` and `error.hint` on failure. Then read `warnings`: what the
command saw that may make its result mean less, such as a doctor that has not passed. A warning
never changes `ok` or the exit code.

Add `--brief` for one short line: each field but a `lint` warning cut at 200 characters, without
`error.hint`.

- `check-failed`, exit code 1: read `error.message` and the files in the envelope's `evidence`, then
  follow [When it goes wrong](references/when-it-goes-wrong.md).
- `usage`, exit code 2: fix the command; `--help` shows its flags.
- `read-only`, exit code 3: leave the write undone, say in `--not-reached` what you could not check,
  and list the write in your reply.
- `not-running`, exit code 3: run the commands in `error.hint`, then drive the feature again.
- `environment`, exit code 4: fix the problem on this machine, such as a missing browser, and retry.
- `internal`, exit code 4: report the command and `error.message`. The CLI has a bug.
- `timeout`, exit code 5: retry once with `--timeout-ms` set to twice the `durationMs` of the
  envelope that timed out, and report a second timeout.

## Targets

<!-- repo: targets -->

| Target  | Start with                                                                                     | Access     | Notes                                   |
| ------- | ---------------------------------------------------------------------------------------------- | ---------- | --------------------------------------- |
| `local` | `bun verify use --target local`, then `bun verify up`                                          | read-write | The shop example, on an empty database. |
| `demo`  | `bun verify use --target demo`, then `SHOP_DEMO_URL=http://127.0.0.1:<port> bun verify attach` | read-only  | A shop that `bun verify` did not start. |

Check a change on `local`: your edits never reach the app of `demo`. Use `demo` only to see a
read-only target refuse a write. Start its shop with `bun packages/shop-example/src/shop-app.ts` in
the background; its first output line holds the port. After `bun verify detach`, stop the shop you
started, and run `bun verify use --target local`.

<!-- /repo -->

## Commands

Run `bun verify --help` for the list, and `bun verify <group> --help` for a group.

<!-- repo: commands -->

- `bun verify action place-order` places one order and returns its `id`.
- `bun verify orders count` counts the orders, in `data.orders`.

<!-- /repo -->

<!-- repo: registry -->

The registry,
[`create-wringer-registry.ts`](../../../packages/shop-example/src/create-wringer-registry.ts),
declares each feature's name, summary and area. CI runs `bun verify lint`, and drives no feature, so
drive each feature yourself.

<!-- /repo -->

**Reply:** the PR link that `bun verify publish` returned in `data.pr.url`, or the blocker that
stopped you before `publish`, and each feature you could not check, with the command that failed and
its `error.code`, or what its map says and what you saw.
