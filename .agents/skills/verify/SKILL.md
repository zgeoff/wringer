---
name: verify
description:
  'Checks a change to a wringer package by driving its feature through the real verify CLI against
  the shop example app with `bun verify`, and records the verdict. Load it before you check a change
  to a `@wringer/*` package, drive a feature, or put the verdicts in a PR.'
metadata:
  wringer-template: 'sha256:14f4eb243447'
  wringer-command: bun verify
---

# Verify wringer

Use `bun verify` to start the shop example app, drive what your change touches through the real CLI,
and record a verdict that says what you checked. Put the report in the PR as
[Publish](references/publish.md) says, and hand back the PR link and each feature you could not
check, or the blocker that stopped you before `publish`.

## Key rules

- [Check a change](#check-a-change): find the feature, start the app, drive what your change
  touches, record it with `done`, then publish.
- [What counts as proof](#what-counts-as-proof): drive the path a user takes, and show what you did
  and what you then saw.
- [Drive this app](#drive-this-app): keep this repo's conventions and baseline in every check.
- [Keep the map true](#keep-the-map-true): fix a map in the PR that finds it wrong, and keep exact
  values out of it.
- [Read the envelope](#read-the-envelope): branch on `error.code`.
- [Targets](#targets): check a change on `local`.
- [Commands](#commands): `bun verify --help` lists every command.

## References

- [Features](references/features.md): to find the feature your change touches, by area.
- [Publish](references/publish.md): to write the report into the PR, with the upload token.
- [Edit the skill](references/edit-the-skill.md): before you edit this skill, a feature file or the
  registry.

## Check a change

A feature file is a map of one feature, with no steps to run in order. Decide what your change needs
checked, and drive that.

1. In [Features](references/features.md), find each feature your change touches, and each feature
   your task names. A driver package has its own feature. A change to `@wringer/core` touches `runs`
   or `verdicts`, and a change to `@wringer/gunshi` touches `cli`, `lint` or `guide`. Read the file
   of each one.
2. Run `bun verify use --target local`, then `bun verify up`. Then run `bun verify doctor`. Expect:
   `data.passed: true`. When a check fails, fix its cause, and run `doctor` again.
3. Take the features one at a time. Run `bun verify use --feature <feature>`, so what you run next
   counts towards its verdict. Drive each path your change can affect with the commands in the map's
   "How to drive it", or any other command `--help` lists, from the repo root, and open each file in
   `evidence`. Drive a feature first or last when its map says so. When a command fails, do what its
   `error.code` says in [Read the envelope](#read-the-envelope). Then act on what you saw:
   - When your change broke the feature, fix the package, run `bun verify up --restart` and
     `bun verify doctor`, and drive the feature again.
   - When the map is wrong, or your change means to change what it describes, fix the map as
     [Keep the map true](#keep-the-map-true) says, and run `bun verify lint`.
   - When you can't check a path, such as a bug your change didn't cause, go on, and name it in the
     next step.
4. Record the feature's verdict before you go on to the next one: `done` records it for the feature
   that `use` selected. Run `bun verify done --checked '<what you did, and what you then saw>'`. Add
   `--not-reached '<what you could not check, and why>'` when there is any, or pass it alone when
   you checked nothing. The report prints both in a public PR, so write what a reviewer needs, and
   leave out secrets, host names and paths outside the repo. Expect: `ok: true`. When the output
   holds `warnings`, such as `stale-app` after an edit to a package, do what each `hint` says, drive
   the feature again, and run `done` again: a warning you leave shows in the report. Then go back to
   step 3 for the next feature.
5. Run `bun verify report --human`. Expect: a block for each feature from step 1, with a tick, or a
   warning sign on a verdict with a warning or with no `--checked` text. Stop the run with
   `bun verify down`, so the app frees its memory before the push's git hook. Push the branch, open
   its PR when none is open, and publish the report as [Publish](references/publish.md) says.
   Expect: `ok: true`, and the report in the PR's description. After a later commit, publish again.

## What counts as proof

Keep these rules in every check. A verdict is your claim that you kept them. Here the user is an
agent that runs a command of the CLI, and the page is that command's own output.

- Drive the path a user takes. Use a query command to read state before and after that path, and
  never to make the change the user would make.
- Run `use --feature` before you drive a feature, so that its commands and evidence count towards
  its verdict.
- Run `doctor` before you drive, and act on its warnings. A check of a stale app proves nothing.
- Cover each way in, and each of the success, cancel, error, empty and reload paths that the change
  can affect.
- Check an effect beyond the page, such as a stored row, a log line or a response.
- Show the trigger and the end state together: say in `--checked` what you did and what you then
  saw, and keep the evidence of both.
- Count a stub or a fake only when it stands where the real outside system would, such as a fake
  payment API that the app calls over HTTP. Count none that skips the app's own code, its storage,
  or the path under test.
- When a path can't be reached, name it in `done`, say what blocks it, and drive the closest path
  that can.

## Drive this app

Keep these conventions and this baseline in every check. They hold for every feature, so leave them
out of each map.

<!-- repo: conventions -->

- Check each change on the shop example. Each run on `local` starts it on a new, empty database.
  `bun verify up` in a run keeps that run and its rows, and `bun verify up --restart` and
  `bun verify down` empty the database.
- `done` records a verdict only in a run. When a feature needs no app, such as `lint` or `guide`,
  start a run anyway for its verdict.

<!-- /repo -->

## Keep the map true

- When a map disagrees with the app, fix the map in the same pull request.
- When a change adds or changes behaviour, update the map in the same pull request.
- Keep a map at the level of behaviour, and short enough to drive without reading the source.
- Split a file when one of its sections needs its own preconditions.
- Write a fact that holds for every feature in [Drive this app](#drive-this-app), never in a map.

Write in a map what a user can see, such as "the heading reads 'Order <id> placed'". Leave out a
value that only a fixture gives, such as a seeded record's ID or a row count after a known script.
Nothing checks a map's values, so a map that asserts them is a test that nobody runs. Move such a
check to the package's tests.

## Read the envelope

Each command prints one JSON envelope as its last line, or text with `--human`. Read `ok`, then
`data` on success, or `error.code` and `error.hint` on failure. Then read `warnings`: what the
command saw that may make its result mean less, such as a doctor that has not passed. A warning
never changes `ok` or the exit code.

Add `--brief` for one short line: each field but a `lint` warning cut at 200 characters, without
`error.hint`.

- `check-failed`, exit code 1: read `error.message` and the files in the envelope's `evidence`, then
  follow step 3 of [Check a change](#check-a-change).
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
