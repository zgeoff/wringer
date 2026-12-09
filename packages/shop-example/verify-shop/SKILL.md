---
name: verify-shop
description:
  'Uses the example shop app the way a user would with `bun verify:shop`, and records the verdict
  that says what you checked. Load it before you check a change to the shop example in the running
  app, drive a feature, or put the verdicts in a PR.'
metadata:
  wringer-template: 'sha256:6b3c194f05b6'
  wringer-command: bun verify:shop
---

# Verify the shop example

Use `bun verify:shop` to start the app, drive what your change touches the way a user would, and
record a verdict of what you checked. Publish the report to the PR, and hand back its link and each
feature you could not check.

## Key rules

- [Check a change](#check-a-change): drive what your change touches, `done`, then publish.
- [What counts as proof](#what-counts-as-proof): the user's path, with trigger and end state.
- [Drive this app](#drive-this-app): this repo's targets, conventions and baseline.

## References

- [Features](references/features.md): to find the feature your change touches, by area.
- [Edit the skill](references/edit-the-skill.md): before you write or fix a map, or edit this skill
  or the registry.
- [When it goes wrong](references/when-it-goes-wrong.md): when a command fails, a feature misbehaves
  or `done` warns, and what to write in a verdict.
- [Exit codes](references/exit-codes.md): what to do for a failed command's `error.code`.
- [The envelope](references/envelope.md): to read a command's output, or print it in one line.

## Check a change

A feature file is a map, with no steps to run in order. Decide what your change needs checked, and
drive that. Run `bun verify:shop --help` for the commands, and `bun verify:shop <command> --help`
for a command's flags, before you guess one. When anything goes wrong, read
[When it goes wrong](references/when-it-goes-wrong.md).

1. In [Features](references/features.md), find each feature your change touches or your task names,
   and read its map.
2. Start the target your task names, or the first target in [Drive this app](#drive-this-app). `up`
   starts a launch target's app from your worktree. `attach` connects to an app that runs elsewhere,
   which never holds your edits. Run `bun verify:shop doctor`. Expect: `data.passed: true`.
3. Take one feature at a time. Run `bun verify:shop use --feature <feature>`, then drive each path
   your change can affect with the map's "How to drive it", and open each file in `evidence`.
4. Before the next feature, run
   `bun verify:shop done --checked '<what you did, and what you then saw, in 1,000 characters or fewer>'`.
   Expect: `ok: true`, and no `warnings`.
5. Run `bun verify:shop report --human`. Expect: a tick for each feature. Stop the run with `down`,
   or with `detach` for an attached app, so the run's processes free their memory before the push's
   git hook. Push, open the PR, and run `bun verify:shop publish`. Expect: `ok: true`. Publish again
   after each later commit.

## What counts as proof

Keep these rules in every check. A verdict is your claim that you kept them.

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

- Check a change on `local`: run `bun verify:shop use --target local`, then `bun verify:shop up`.
  Each run starts the app on an empty database. `bun verify:shop up` in a run keeps that run and its
  orders, and `bun verify:shop up --restart` starts a new run.
- `demo` is a read-only app that `bun verify:shop` did not start. To try it, run
  `bun packages/shop-example/src/shop-app.ts` in the background; its first output line holds the
  port. Then run `bun verify:shop use --target demo`, then
  `SHOP_DEMO_URL=http://127.0.0.1:<port> bun verify:shop attach`. It keeps the orders its app
  already holds. After `bun verify:shop detach`, stop only an app you started.
- Only `local` has the database, stream, terminal and MCP drivers, so drive the features that use
  them on `local`. `stream read` keeps no evidence: quote the log line in `done`.
- Drive `order-failure` last. Its map drops the `orders` table, so every later order fails until
  `bun verify:shop up --restart` and `bun verify:shop doctor`.
- The shop sells one item: the `item` of every order is `mug`.
- Wait for a word the app shows, such as "placed", and never for a whole heading that holds an ID.
- The registry is [`create-shop-registry.ts`](../src/create-shop-registry.ts), and a test runs the
  shop's `lint`. Before you edit this skill or a feature file, follow the skill steps in
  [AGENTS.md](../../../AGENTS.md).

<!-- /repo -->

**Reply:** the PR link that `bun verify:shop publish` returned in `data.pr.url`, and each feature
you could not check, with the command that failed and its `error.code`, or what its map says and
what you saw.
