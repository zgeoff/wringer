---
name: verify
description:
  'Checks a change to a wringer package by driving its feature through the real verify CLI against
  the shop example app with `bun verify`, and records the verdict. Load it before you check a change
  to a `@wringer/*` package, drive a feature, or put the verdicts in a PR.'
metadata:
  wringer-template: 'sha256:6c3edef0f22b'
  wringer-command: bun verify
---

# Verify wringer

Use `bun verify` to start the shop example app, drive what your change touches through the real CLI,
and record a verdict that says what you checked. Put the report in the PR as
[Publish](references/publish.md) says, and hand back the PR link and each feature you could not
check. When a blocker stops you before `publish`, hand back the blocker.

## Key rules

- [Check a change](#check-a-change): find the feature in the index, read its map, drive what your
  change touches, run `done` with what you checked, then publish.
- [What counts as proof](#what-counts-as-proof): drive the path a user takes, and check an effect
  beyond the page.
- [Keep the map true](#keep-the-map-true): fix a map in the PR that finds it wrong.
- [Read the envelope](#read-the-envelope): branch on `error.code`.
- [Targets](#targets): check a change on `local`.
- [Commands](#commands): `bun verify --help` lists every command.
- [Edit the skill and the registry](#edit-the-skill-and-the-registry): write a feature file as a
  map, and run `lint` after each edit.

## References

- [Features](references/features.md): to find the feature your change touches, by area.
- [Publish](references/publish.md): to write the report into the PR, with the upload token.
- [Edit the skill](references/edit-the-skill.md): before you edit this skill or a feature file.

## Check a change

A feature file is a map of one feature. It gives no steps to run in order: you decide what your
change needs checked, and drive that.

1. In [Features](references/features.md), find each feature your change touches, and each feature
   your task names. A driver package has its own feature. A change to `@wringer/core` touches `runs`
   or `verdicts`, and a change to `@wringer/gunshi` touches `cli`, `lint` or `guide`. Read the file
   of each one.
2. Run `bun verify use --target local`, then `bun verify up`. Expect: `ok: true`, and the app's
   endpoints in `data.endpoints`. The run lasts until `down`.
3. Run `bun verify doctor`. Expect: `data.passed: true`. When a check fails, fix its cause, and run
   `doctor` again.
4. Run `bun verify use --feature <feature>`. From the feature's map and
   [What counts as proof](#what-counts-as-proof), list the paths your change can affect. Drive each
   one from the repo root with the commands under the map's "How to drive it", and with any other
   command that `--help` lists. Open each file a command lists in `evidence`.
5. Act on what you saw:
   - When the feature works, go on to step 6.
   - When your change broke the feature, fix the package. Then run `bun verify up --restart` and
     `bun verify doctor`, and drive the feature again.
   - When the map is wrong, or your change means to change what it describes, fix the map as
     [Keep the map true](#keep-the-map-true) says, and run `bun verify lint`.
   - In any other case, such as a bug your change did not cause, go on to step 6, and say in
     `--not-reached` what you could not check and why.
6. Record the verdict. Finish each edit to the packages first: after an edit, run
   `bun verify up --restart` and drive the feature again, or `done` warns with `stale-app`. Run
   `bun verify done --checked '<what you checked, and what you saw>'`. Add
   `--not-reached '<what you could not check, and why>'` when there is any, or pass it alone when
   you checked nothing. Each text holds 1,000 characters at most. The report prints your words in a
   public PR: leave out secrets, host names and paths outside the repo. Expect: `ok: true`. When the
   envelope holds `warnings`, run the command in each `hint`, drive the feature again, and run
   `done` again: a warning you leave shows in the report.
7. Repeat steps 4 to 6 for each feature from step 1. When a map's "Gotchas" says to drive a feature
   first or last, do so.
8. Run `bun verify report --human`. Expect: a block with a tick for each feature from step 1. Then
   run `bun verify down`, so the app holds no memory while the push's git hook runs.
9. Push the branch, and open a PR for it when none is open: without one, `publish` fails and writes
   nothing.
10. Publish the report as [Publish](references/publish.md) says: `publish` needs the upload token,
    read in a subshell. Expect: `ok: true`. After a later commit or rebase, publish again, so the
    report says how far each verdict's commit is behind the head.

## What counts as proof

Keep these rules in every check. A verdict is your claim that you kept them. Here the user is an
agent that runs a command of the CLI, and the page is that command's own output.

- Drive the path a user takes. Use a query command to read state before and after that path, and
  never to make the change the user would make.
- Run `use --feature` before you drive a feature, so that its commands and evidence count towards
  its verdict.
- Run `doctor` before you drive, and act on its warnings.
- Cover each way in, and each of the success, cancel, error, empty and reload paths that the change
  can affect.
- Check an effect beyond the page, such as a stored row, a log line or a response.
- When a path can't be reached, name it in `done`, say what blocks it, and drive the closest path
  that can.

## Keep the map true

- When a map disagrees with the app, fix the map in the same pull request.
- When a change adds or changes behaviour, update the map in the same pull request.
- Keep a map at the level of behaviour, and short enough to drive without reading the source.
- Split a file when one of its sections needs its own preconditions.

Write in a map what a user can see, such as "the heading reads 'Order <id> placed'". Leave out a
value that only a fixture gives, such as a seeded record's ID or a row count after a known script,
and move a check of it to the package's tests.

## Read the envelope

Each command prints one JSON envelope as its last line, or text with `--human`. Read `ok`, then
`data` on success, or `error.code` and `error.hint` on failure. Then read `warnings`: what the
command saw that may make its result mean less, such as a doctor that has not passed. A warning
never changes `ok` or the exit code.

Add `--brief` to print one short line instead. It cuts each field at 200 characters and leaves out
`error.hint`.

- `check-failed`, exit code 1: read `error.message` and the files in the envelope's `evidence`, then
  follow step 5 of [Check a change](#check-a-change).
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

## Edit the skill and the registry

<!-- repo: registry -->

The registry,
[`create-wringer-registry.ts`](../../../packages/shop-example/src/create-wringer-registry.ts),
declares each feature's name, summary and area. CI runs `bun verify lint`, and drives no feature, so
drive each feature yourself.

<!-- /repo -->

Before you edit this skill or a feature file, read [Edit the skill](references/edit-the-skill.md).
After you change this skill, a feature file or the registry, run `bun verify lint`. Fix each failure
it reports, and read each warning.

**Reply:** the PR link that `bun verify publish` returned in `data.pr.url`, or the blocker that
stopped you before `publish`, and each feature you could not check, with the command that failed and
its `error.code`, or what its map says and what you saw.
