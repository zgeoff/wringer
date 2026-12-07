---
name: verify-shop
description:
  'Uses the example shop app the way a user would with `bun verify:shop`, and records the verdict
  that says what you checked. Load it before you check a change to the shop example in the running
  app, drive a feature, or put the verdicts in a PR.'
metadata:
  wringer-template: 'sha256:0426214c7a98'
  wringer-command: bun verify:shop
---

# Verify the shop example

Use `bun verify:shop` to start the app, use each feature your change touches the way a user would,
and record a verdict that says what you checked. Put the report in the PR with
`bun verify:shop publish`, and hand back the PR link and each feature you could not check.

## Key rules

- [Check a change](#check-a-change): read the feature's file, start a run, drive what your change
  touches, run `done` with what you checked, then publish.
- [Read the envelope](#read-the-envelope): branch on the exit code and `error.code`, never on the
  message, which can change in any release.
- [Targets](#targets): check a change on a launch target, a target whose app `bun verify:shop up`
  starts from your worktree.
- [Commands](#commands): read `--help` before you guess a flag.
- [Edit the skill and the registry](#edit-the-skill-and-the-registry): fix a feature's file with the
  feature, read the reference before you edit the skill, and run `lint`.

## References

- [Exit codes](references/exit-codes.md): when a command fails, what to do for its exit code and
  `error.code`.
- [Edit the skill](references/edit-the-skill.md): before you edit this skill or a feature file.
- [Features](references/features.md): to find a feature's file. Read that file before you drive the
  feature.

## Check a change

1. In [Features](references/features.md), find each feature your change touches and each feature
   your task names. Read the file of each one.
2. Pick the target your task names. When it names none, take the first launch target in the
   [Targets](#targets) table. Run the commands in its row. `up` or `attach` starts a run, which
   lasts until `down` or `detach`. Expect from `up` or `attach`: `ok: true`, and the app's endpoints
   in `data.endpoints`.
3. Run `bun verify:shop doctor`. Expect: `data.passed: true`. When a check fails, fix its cause, and
   run `doctor` again. A command still runs while the doctor has not passed, and its envelope then
   holds a warning.
4. Run `bun verify:shop use --feature <feature>`. Then drive what your change touches: run the
   commands of the feature file's `## Journey` that reach it, block by block in order, and any other
   command that shows the change works. A block may use a variable that an earlier block set: when
   your shell keeps no variables between commands, run those blocks as one command. Compare the app
   with the file's `## End state`, and open each file a command lists in `evidence`. When a command
   fails, do what its row in [Exit codes](references/exit-codes.md) says.
5. Act on what you saw:
   - When the feature works, go on to step 6.
   - When your change broke the feature, fix the app's code. Then run `bun verify:shop up --restart`
     and `bun verify:shop doctor`, and drive the feature again.
   - When your change means to change the journey or the end state, fix the feature's file, run
     `bun verify:shop lint`, and drive the feature again.
   - In any other case, such as a `read-only` failure or a bug your change did not cause, go on to
     step 6, and say in `--not-reached` what you could not check and why.
6. Record the verdict:
   - Finish each edit to the app's code first. After an edit, run `bun verify:shop up --restart` and
     drive the feature again: the app still runs the code from before the edit, and `done` warns
     with `stale-app`.
   - Run `bun verify:shop done --checked '<what you checked, and what you saw>'`. Add
     `--not-reached '<what you could not check, and why>'` when there is any, or pass it alone when
     you checked nothing. Each text holds 1,000 characters at most. The report prints your words
     under the feature, so write what a reviewer needs, and no secret.
   - Expect: `ok: true`. `done` records the verdict for the feature that `use --feature` set, or
     that `--feature` names.
   - Read `warnings` in the envelope. Each warning has a `hint` with the command that puts it right.
     Run that command, drive the feature again, and run `done` again. A warning you leave shows in
     the report, with a warning sign on the feature.
7. Repeat steps 4 to 6 for each feature from step 1, in the order that
   [Features](references/features.md) lists them. When the [Targets](#targets) section says to run a
   feature's journey last, drive that feature after every other one.
8. Run `bun verify:shop report --human` to read the report. Expect: one block for each feature from
   step 1, each with a tick. A warning sign means the verdict has a warning, or has no `--checked`
   text.
9. End the run: `bun verify:shop down` after `up`, or `bun verify:shop detach` after `attach`.
   `down` stops the app before you push, so it does not hold memory while the push's git hook runs.
   `publish` uploads files and writes the report, and does not need the app.
10. Push the branch, and open a PR for it when none is open. Without an open PR, `publish` fails and
    writes nothing. Run `bun verify:shop publish`. To write to a PR other than the branch's own, add
    `--pr <number>`. Expect: `ok: true`, and `data.action` of `created`, `replaced` or `unchanged`.
    It writes the report into the PR's description. `publish` fails with `check-failed` when the
    branch has no verdict. After a later commit or rebase, run `publish` again, so the report says
    how far each verdict's commit is behind the head.

## Read the envelope

Each command prints one JSON envelope as its last line, or text with `--human`. A streaming command,
such as `doctor`, prints JSON event lines before the envelope.

Add `--brief` to print one short line and no event lines. Use it when you only need to know whether
the command passed. The line holds:

- `<command> ok=<true|false>`;
- `error.code` and `error.message` on failure, or `data` on success, each cut at 200 characters;
- `truncatedPath`, when the data was too large;
- `evidence=<count>`;
- `warning.<code>` and its message, once for each warning.

`--brief` leaves out `error.hint`. Run the command again without `--brief` to read the hint.

Read these fields:

- `ok`, then `data` on success, or `error.code`, `error.message` and `error.hint` on failure;
- `warnings`: what the command saw that may make its result mean less, such as a doctor that has not
  passed. Each has a `code`, a `message` and a `hint`. A warning never changes `ok` or the exit
  code;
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

The registry, [`create-shop-registry.ts`](../src/create-shop-registry.ts), declares the targets,
actions, commands, doctor checks and features. In this repo, a test runs the shop's `lint`. Before
you edit this skill or a feature file, follow the skill steps in [AGENTS.md](../../../AGENTS.md).

<!-- /repo -->

When your change adds a feature, add it to the registry with a name and a summary, and write its
file.

When a change to a feature makes its journey or its end state wrong, fix the feature's file in the
same PR. Before you edit this skill or a feature file, read
[Edit the skill](references/edit-the-skill.md). After you change this skill, a feature file or the
registry, run `bun verify:shop lint`, and fix each failure it reports.

**Reply:** the PR link that `bun verify:shop publish` returned in `data.pr.url`, and each feature
you could not check, with the command that failed and its `error.code`, or the end state you
expected and what you saw.
