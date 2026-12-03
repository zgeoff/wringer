---
name: verify-shop
description:
  'Uses the example shop app the way a user would with `bun verify:shop`, and records the verdict
  that a feature works. Load it before you check a change to the shop example in the running app,
  run the journey of a feature, or put the verdicts in a PR.'
metadata:
  wringer-template: 'sha256:75f69700f77f'
  wringer-command: bun verify:shop
---

# Verify the shop example

Use `bun verify:shop` to start the app, use each feature your change touches the way a user would,
and record a verdict that it works. Put the report in the PR with `bun verify:shop publish`, and
hand back the PR link and each feature you could not verify. Leave `bun verify:shop gate` to CI: it
reads the report from the PR description, and fails a PR that changes a feature with no verdict
there.

## Key rules

- [Check a change](#check-a-change): for each changed feature, run `journey run`, judge its result
  and the end state in one turn, then `done`.
- [Read the envelope](#read-the-envelope): branch on the exit code and `error.code`, never on the
  message, which can change in any release.
- [Targets](#targets): check a change on a launch target, a target whose app `bun verify:shop up`
  starts from your worktree.
- [Commands](#commands): read `--help` before you guess a flag.
- [Edit the skill and the registry](#edit-the-skill-and-the-registry): map each new file in the
  registry, read the reference before you edit the skill, and run `lint`.

## References

- [Exit codes](references/exit-codes.md): when a command fails, what to do for its exit code and
  `error.code`.
- [Edit the skill](references/edit-the-skill.md): before you edit this skill or a feature file.

Read a feature's file before you run its journey.

<!-- wringer:features -->

| Feature       | Summary                                       | File                                                                       |
| ------------- | --------------------------------------------- | -------------------------------------------------------------------------- |
| place-order   | Place an order from the shop page             | [references/feature-place-order.md](references/feature-place-order.md)     |
| order-failure | Show on the page that an order failed         | [references/feature-order-failure.md](references/feature-order-failure.md) |
| list-orders   | List the placed orders through the orders API | [references/feature-list-orders.md](references/feature-list-orders.md)     |
| order-log     | Log one line for each order placed            | [references/feature-order-log.md](references/feature-order-log.md)         |

<!-- /wringer:features -->

## Check a change

1. Run `bun verify:shop report`. In `data.report.features`, a feature shows `changed: true` when a
   file that its `entries` import, or that matches its `extra` or `paths`, in the
   [registry](#edit-the-skill-and-the-registry) differs from the default branch, committed or not.
2. Pick the target your task names. When it names none, take the first launch target in the
   [Targets](#targets) table. Run the commands in its row. `up` or `attach` starts a run, which
   lasts until `down` or `detach`. Expect from `up` or `attach`: `ok: true`, and the app's endpoints
   in `data.endpoints`.
3. Run `bun verify:shop doctor`. Expect: `data.passed: true`. When a check fails, fix its cause, and
   run `doctor` again.
4. Run `bun verify:shop journey run <feature>` for a feature in [References](#references). It runs
   the `bash` blocks of the feature's `## Journey` as one bash script, and stops at the first
   command that fails. Expect: `ok: true`. On an `error.code` other than `check-failed`, do what its
   row in [Exit codes](references/exit-codes.md) says.
5. Judge the result's `data` in one turn, then act on it:
   - Open the `evidence` of each `data.judge` item, and decide whether its `text` holds. Compare
     `data.final` and the app with `data.endState`.
   - After a `check-failed`, read `data.stop`: the command that stopped the journey (`line`,
     `shell`), what it returned (`error`, `data`), and its step's prose (`expect`).
   - When the journey passed, each judge item holds and the end state matches, go on to step 6.
   - When your change broke the feature, fix the app's code. Then run
     `bun verify:shop up --restart`, `bun verify:shop doctor` and `journey run` again.
   - When your change means to change the journey or the end state, fix the feature's file, run
     `bun verify:shop lint`, and run `journey run` again.
   - In any other case, such as a `read-only` failure or a bug your change did not cause, skip
     `done` for this feature. List it in your reply with the end state you expected and the `data`
     you got.
6. Record the verdict:
   - Finish each edit to a file the feature owns first, so the verdict covers your final code. An
     edit after `done` makes the verdict `stale`. The gate still passes a stale verdict, and the
     report marks it verified at an earlier state. A commit alone leaves the verdict as it was.
   - Once the end state matches in step 5, run `bun verify:shop done`. Expect: `ok: true`. `done`
     records a verdict for the feature that `use --feature` set.
   - `done` fails with `check-failed` until a journey command succeeds after `doctor`, and while the
     feature's last `journey run` in this run failed.
7. Repeat steps 4 to 6 for each feature with `changed: true`, and for each feature your task names,
   in the order of the table in [References](#references). When the [Targets](#targets) section says
   to run a feature's journey last, run it after every other journey.
8. Run `bun verify:shop report --human` to read the report. Expect: each changed feature you did not
   skip in step 5 shows as verified, or as verified at an earlier state. Repeat steps 4 to 6 for
   each feature with no verdict.
9. End the run: `bun verify:shop down` after `up`, or `bun verify:shop detach` after `attach`.
   `down` stops the app before you push, so it does not hold memory while the push's git hook runs.
   `publish` uploads files and writes the report, and does not need the app.
10. Push the branch, and open a PR for it when none is open. Without an open PR, `publish` fails and
    writes nothing. Run `bun verify:shop publish`, even when you skipped a feature. To write to a PR
    other than the branch's own, add `--pr <number>`. Expect: `ok: true`, and `data.action` of
    `created`, `replaced` or `unchanged`. It writes the report into the PR's description, the only
    report the gate reads. After a later edit or rebase, run `publish` again, so the report marks
    each stale verdict. You do not need to run the journey again.

## Read the envelope

Each command prints one JSON envelope as its last line, or text with `--human`. A streaming command,
such as `doctor`, prints JSON event lines before the envelope.

Add `--brief` to print one short line and no event lines. Use it when you only need to know whether
the command passed. The line holds:

- `<command> ok=<true|false>`;
- `error.code` and `error.message` on failure, or `data` on success, each cut at 200 characters;
- `truncatedPath`, when the data was too large;
- `evidence=<count>`.

`--brief` leaves out `error.hint`. Run the command again without `--brief` to read the hint.

Read these fields:

- `ok`, then `data` on success, or `error.code`, `error.message` and `error.hint` on failure;
- `evidence`: the files the command kept, under `.wringer/`;
- `truncatedPath`: the file that holds `data` when it was too large to print.

When a command fails, find its exit code and `error.code` in [Exit codes](references/exit-codes.md),
and do what that row says.

## Targets

Start a launch target's app with `bun verify:shop up`, and stop it with `bun verify:shop down`.
Connect to an attach target, a target whose app runs apart from `bun verify:shop`, with
`bun verify:shop attach`. `bun verify:shop detach` leaves it running. Your edits never reach an
attach target's app, so check a change on a launch target.

Run `bun verify:shop use --target <target>` to point every later command at a target. `use` saves
the choice in this worktree's `.wringer/`, for every shell and session. `--target` on one command
points that command alone. A command with neither runs on the registry's first target, so run `use`
first.

<!-- repo: targets -->

| Target  | Start with                                                                                               | Access     | Notes                                        |
| ------- | -------------------------------------------------------------------------------------------------------- | ---------- | -------------------------------------------- |
| `local` | `bun verify:shop use --target local`, then `bun verify:shop up`                                          | read-write | An empty database in the run's folder.       |
| `demo`  | `bun verify:shop use --target demo`, then `SHOP_DEMO_URL=http://127.0.0.1:<port> bun verify:shop attach` | read-only  | An app that `bun verify:shop` did not start. |

To try `demo`, run `bun packages/shop-example/src/shop-app.ts` in the background; its first output
line holds the port. After `bun verify:shop detach`, stop only an app you started.

Run `order-failure` last. It drops the `orders` table, so every later order fails until
`bun verify:shop up --restart` and `bun verify:shop doctor`.

<!-- /repo -->

## Commands

Run `bun verify:shop --help` for the list, with each command marked `[read]` or `[write]`. A
read-only target refuses each `[write]` command except `publish`, which writes no app data. `up` and
`down` are `[read]`, but start and stop the app. Run `bun verify:shop <command> --help` for a
command's flags. The top-level list shows only the name of a group, such as `action`: run
`bun verify:shop <group> --help` for its commands.

- Write a negative number with `=`, as in `--offset=-5`.
- Pass an object as JSON text, as in `--filter '{"shelf":"top"}'`.

<!-- repo: commands -->

- `bun verify:shop action place-order` places an order, with its `id` in `data.id`.
- `bun verify:shop orders count` counts the orders, in `data.orders`.
- `bun verify:shop db query '<sql>'` runs SQL on `local`'s database; add `--write` to write.
- `bun verify:shop stream read app` returns the log lines since any `use` last ran. It keeps no
  evidence: quote the line in your reply.

<!-- /repo -->

## Edit the skill and the registry

<!-- repo: registry -->

The registry, [`create-shop-registry.ts`](../src/create-shop-registry.ts), declares each feature's
`paths` and the ignore list.

In this repo, CI runs the shop's `lint` through a test and never runs its `gate`, so no check fails
a PR that lacks a shop verdict. List each feature you skip in your reply. Before you edit this skill
or a feature file, follow the skill steps in [AGENTS.md](../../../AGENTS.md).

<!-- /repo -->

In the registry, map each file your change adds. A file that a feature's entry imports needs no
edit. Add any other file to a feature's `extra`, to `.shared()` or to `.ignore()`. The gate fails on
a changed file that no feature owns and no glob matches. Add a file that the running app never
reads, such as a test, to `.ignore()`. `bun verify:shop features` lists each feature's entries and
how many files they reach, and `bun verify:shop features --feature <name>` lists those files.

When a change to a feature breaks its journey, fix the journey in the same PR. Before you edit this
skill or a feature file, read [Edit the skill](references/edit-the-skill.md). After you change this
skill, a feature file or the registry, run `bun verify:shop lint`, and fix each failure it reports.

**Reply:** the PR link that `bun verify:shop publish` returned in `data.pr.url`, and each feature
you could not verify, with the command that failed and its `error.code`, or the end state you
expected and the `data` you got.
