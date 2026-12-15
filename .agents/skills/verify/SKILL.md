---
name: verify
description:
  'Checks a change to a wringer package by driving its feature through the real verify CLI against
  the shop example app with `bun verify`, and records the verdict. Load it before you check a change
  to a `@wringer/*` package, drive a feature, or put the verdicts in a PR.'
metadata:
  wringer-template: 'sha256:e167803bf7f2'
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
- [Drive this app](#drive-this-app): this repo's targets, conventions and baseline.
- [Read the envelope](#read-the-envelope): branch on `error.code`.

## References

- [Features](references/features.md): to find the feature your change touches, by area.
- [When it goes wrong](references/when-it-goes-wrong.md): when a command fails, a feature misbehaves
  or `done` warns, and what to write in a verdict.
- [Publish](references/publish.md): to write the report into the PR, with the upload token.
- [Edit the skill](references/edit-the-skill.md): before you write or fix a map, or edit this skill
  or the registry.

## Check a change

A feature file is a map, with no steps to run in order. Decide what your change needs checked, and
drive that. Run `bun verify --help` for the commands, and `bun verify <command> --help` for a
command's flags, before you guess one. When anything goes wrong, read
[When it goes wrong](references/when-it-goes-wrong.md).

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

These hold for every feature, so keep them here and out of each map. The help marks each command
`[read]` or `[write]`, and a read-only target refuses each `[write]` command but `publish`.

<!-- repo: conventions -->

- Check each change on the shop example, on `local`: run `bun verify use --target local`, then
  `bun verify up`. Each run on `local` starts it on a new, empty database. `bun verify up` in a run
  keeps that run and its rows, and `bun verify up --restart` and `bun verify down` empty the
  database.
- `demo` is a read-only shop that `bun verify` did not start, and your edits never reach it. Use it
  only to see a read-only target refuse a write. Start its shop with
  `bun packages/shop-example/src/shop-app.ts` in the background; its first output line holds the
  port. Then run `bun verify use --target demo`, then
  `SHOP_DEMO_URL=http://127.0.0.1:<port> bun verify attach`. After `bun verify detach`, stop the
  shop you started, and run `bun verify use --target local`.
- `done` records a verdict only in a run. When a feature needs no app, such as `lint` or `guide`,
  start a run anyway for its verdict.
- The registry is
  [`create-wringer-registry.ts`](../../../packages/shop-example/src/create-wringer-registry.ts). CI
  runs `bun verify lint`, and drives no feature, so drive each feature yourself.

<!-- /repo -->

## Read the envelope

Each command prints one JSON envelope as its last line, or text with `--human`. Read `ok`, then
`data` on success, or `error.code` and `error.hint` on failure. Then read `warnings`: what the
command saw that may make its result mean less, such as a doctor that has not passed. A warning
never changes `ok` or the exit code.

Add `--brief` to print one short line. It cuts each field at 200 characters, except a `lint`
warning, and leaves out `error.hint`. To read the whole of a value that `--brief` cut, run the read
again with `--get` and the value's path, such as `terminal screen --get text`. Never run a write
again to read its output: read what it wrote with a read command. Run a write without `--brief`, so
a failure keeps its hint.

- `check-failed`, exit code 1: read `error.message` and the files in the envelope's `evidence`, then
  follow [When it goes wrong](references/when-it-goes-wrong.md).
- `usage`, exit code 2: fix the command; `--help` shows its flags.
- `read-only`, exit code 3: leave the write undone, say in `--not-reached` what you could not check,
  and list the write in your reply.
- `not-running`, exit code 3: run the commands in `error.hint`, then drive the feature again.
- `target-not-allowed`, exit code 3: the command runs only on the targets in `error.message`. Switch
  to one of those targets as `error.hint` says, or drive the path on this target with another
  command.
- `environment`, exit code 4: fix the problem on this machine, such as a missing browser, and retry.
- `internal`, exit code 4: report the command and `error.message`. The CLI has a bug.
- `timeout`, exit code 5: retry once with `--timeout-ms` set to twice the `durationMs` of the
  envelope that timed out, and report a second timeout.

**Reply:** the PR link that `bun verify publish` returned in `data.pr.url`, or the blocker that
stopped you before `publish`, and each feature you could not check, with the command that failed and
its `error.code`, or what its map says and what you saw.
