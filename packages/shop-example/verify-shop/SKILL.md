---
name: verify-shop
description:
  'Uses the example shop app the way a user would with `bun verify:shop`, and records the verdict
  that says what you checked. Load it before you check a change to the shop example in the running
  app, drive a feature, or put the verdicts in a PR.'
metadata:
  wringer-template: 'sha256:14f4eb243447'
  wringer-command: bun verify:shop
---

# Verify the shop example

Use `bun verify:shop` to start the app, drive what your change touches the way a user would, and
record a verdict of what you checked. Put the report in the PR with `bun verify:shop publish`, and
hand back the PR link and each feature you could not check.

## Key rules

- [Check a change](#check-a-change): find the feature, start the app, drive what your change
  touches, record it with `done`, then publish.
- [What counts as proof](#what-counts-as-proof): drive the path a user takes, and show what you did
  and what you then saw.
- [Drive this app](#drive-this-app): keep this repo's conventions and baseline in every check.
- [Keep the map true](#keep-the-map-true): fix a map in the PR that finds it wrong, and keep exact
  values out of it.
- [Targets](#targets): check a change on a launch target, unless your task names another.
- [Commands](#commands): read `--help` before you guess a flag.

## References

- [Features](references/features.md): to find the feature your change touches, by area.
- [Exit codes](references/exit-codes.md): when a command fails, what to do for its exit code and
  `error.code`.
- [The envelope](references/envelope.md): to read a command's output, its `warnings` or its
  `evidence`, or to print one short line with `--brief`.
- [Edit the skill](references/edit-the-skill.md): before you edit this skill, a feature file or the
  registry.

## Check a change

A feature file is a map of one feature, with no steps to run in order. Decide what your change needs
checked, and drive that.

1. In [Features](references/features.md), find each feature your change touches and each feature
   your task names. Read the file of each one.
2. Pick the target your task names, or the first launch target in [Targets](#targets), and run the
   commands in its row. Then run `bun verify:shop doctor`. Expect: `data.passed: true`. When a check
   fails, fix its cause, and run `doctor` again.
3. Take the features one at a time. Run `bun verify:shop use --feature <feature>`, so what you run
   next counts towards its verdict. Drive each path your change can affect with the commands in the
   map's "How to drive it", or any other command `--help` lists, and open each file in `evidence`.
   Drive a feature last when [Targets](#targets) or its map says so. When a command fails, do what
   [Exit codes](references/exit-codes.md) says. Then act on what you saw:
   - When your change broke the feature, fix the app's code, run `bun verify:shop up --restart` and
     `bun verify:shop doctor`, and drive the feature again.
   - When the map is wrong, or your change means to change what it describes, fix the map as
     [Keep the map true](#keep-the-map-true) says, and run `bun verify:shop lint`.
   - When you can't check a path, such as a write that a read-only target refuses, or one blocked by
     a bug your change didn't cause, go on, and name it in the next step.
4. Record the feature's verdict before you go on to the next one: `done` records it for the feature
   that `use` selected. Run
   `bun verify:shop done --checked '<what you did, and what you then saw>'`. Add
   `--not-reached '<what you could not check, and why>'` when there is any, or pass it alone when
   you checked nothing. The report prints both, so write what a reviewer needs, and no secret.
   Expect: `ok: true`. When the output holds `warnings`, such as `stale-app` after an edit to the
   app, do what each `hint` says, drive the feature again, and run `done` again: a warning you leave
   shows in the report. Then go back to step 3 for the next feature.
5. Run `bun verify:shop report --human`. Expect: a block for each feature from step 1, with a tick,
   or a warning sign on a verdict with a warning or with no `--checked` text. Stop the run with
   `bun verify:shop down` or `bun verify:shop detach`, so the app frees its memory before the push's
   git hook. Push the branch, open its PR when none is open, and run `bun verify:shop publish`.
   Expect: `ok: true`, and the report in the PR's description. After a later commit, run `publish`
   again.

## What counts as proof

Keep these rules in every check. A verdict is your claim that you kept them.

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

- Each run on `local` starts the app on an empty database. `bun verify:shop up` in a run keeps that
  run and its orders, and `bun verify:shop up --restart` starts a new run. An attach target keeps
  the orders its app already holds.
- The shop sells one item: the `item` of every order is `mug`.
- Only `local` has the database, stream, terminal and MCP drivers, so drive the features that use
  them on `local`.
- Wait for a word the app shows, such as "placed", and never for a whole heading that holds an ID.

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
check to the repo's tests.

## Targets

`bun verify:shop up` starts a launch target's app from your worktree, and `bun verify:shop down`
stops it. `bun verify:shop attach` connects to an attach target, whose app runs apart from
`bun verify:shop` and never holds your edits, and `bun verify:shop detach` leaves it running.
`bun verify:shop use --target <target>` points every later command at a target, and `--target` on
one command points that command alone.

<!-- repo: targets -->

| Target  | Start with                                                                                               | Access     | Notes                                        |
| ------- | -------------------------------------------------------------------------------------------------------- | ---------- | -------------------------------------------- |
| `local` | `bun verify:shop use --target local`, then `bun verify:shop up`                                          | read-write | An empty database in the run's folder.       |
| `demo`  | `bun verify:shop use --target demo`, then `SHOP_DEMO_URL=http://127.0.0.1:<port> bun verify:shop attach` | read-only  | An app that `bun verify:shop` did not start. |

To try `demo`, run `bun packages/shop-example/src/shop-app.ts` in the background; its first output
line holds the port. After `bun verify:shop detach`, stop only an app you started.

Drive `order-failure` last. Its map drops the `orders` table, so every later order fails until
`bun verify:shop up --restart` and `bun verify:shop doctor`.

<!-- /repo -->

## Commands

Run `bun verify:shop --help` for the list, with each command marked `[read]` or `[write]`, and
`bun verify:shop <command> --help` for a command's flags. A read-only target refuses each `[write]`
command except `publish`. Write a negative number with `=`, as in `--offset=-5`, and pass an object
as JSON text, as in `--filter '{"shelf":"top"}'`.

<!-- repo: commands -->

- `bun verify:shop action place-order` places an order, with its `id` in `data.id`.
- `bun verify:shop orders count` counts the orders, in `data.orders`.
- `bun verify:shop db query '<sql>'` runs SQL on `local`'s database; add `--write` to write.
- `bun verify:shop stream read app` returns the log lines since any `use` last ran. It keeps no
  evidence: quote the line in `done`.
- `bun verify:shop terminal start tui` starts the shop's terminal screen, and
  `bun verify:shop mcp call <tool>` calls a tool of its MCP server. Only `local` has them.

<!-- /repo -->

<!-- repo: registry -->

The registry, [`create-shop-registry.ts`](../src/create-shop-registry.ts), declares the targets,
actions, commands, doctor checks and features. In this repo, a test runs the shop's `lint`. Before
you edit this skill or a feature file, follow the skill steps in [AGENTS.md](../../../AGENTS.md).

<!-- /repo -->

**Reply:** the PR link that `bun verify:shop publish` returned in `data.pr.url`, and each feature
you could not check, with the command that failed and its `error.code`, or what its map says and
what you saw.
