---
name: verify
description:
  'Checks a change to a wringer package by running its feature through the real verify CLI against
  the shop example app with `bun verify`, and records the verdict. Load it before you check a change
  to a `@wringer/*` package, run a feature journey, or put the verdicts in a PR.'
metadata:
  wringer-template: 'sha256:d1beab5ea9f4'
  wringer-command: bun verify
---

# Verify wringer

Use `bun verify` to start the shop example app, drive each feature your change touches through the
real CLI, and record a verdict. Put the report in the PR with step 11 of
[Check a change](#check-a-change), and hand back the PR link and each feature you could not verify.
When a blocker stops you before `publish`, hand back the blocker.

## Key rules

- [Check a change](#check-a-change): for each changed feature, run `journey run`, judge its result
  and the end state in one turn, then `done`; then end the run, push and publish with the upload
  token read in a subshell.
- [Read the envelope](#read-the-envelope): branch on `error.code`.
- [Commands](#commands): `bun verify --help` lists every command.
- [Edit the skill and the registry](#edit-the-skill-and-the-registry): fix a feature's file in the
  PR that changes the feature's end state, and make each changed file match a registry glob.

## References

- [Features](references/features.md): to find a feature's file. Read that file before you run its
  journey.

## Check a change

1. Run `bun verify report`. A feature in `data.report.features` shows `changed: true` when a file
   that matches its `paths` differs from the default branch. The
   [registry](#edit-the-skill-and-the-registry) holds each feature's `paths`, the file globs it
   owns. The registry has no shared globs, so `bun verify features` shows `shared` empty. The smoke
   features `cli` and `core` list the core paths in their own `paths`. A change to the core paths
   marks only `cli` and `core` changed. A change to a driver's files marks that driver, `cli` and
   `core` changed.
2. Run `bun verify use --target local`, `bun verify up` and `bun verify doctor`. Expect: `doctor`
   returns `data.passed: true`. `up` starts a run, which lasts until `down`. Run every journey on
   `local`: each one writes, and the read-only `demo` target refuses writes. `use` saves the target
   in this worktree's `.wringer/` folder, so it holds in a new shell or session.
3. Run `bun verify journey run <feature>`. It runs the `bash` blocks of the feature file's
   `## Journey` as one bash script from the repo root, and stops at the first command that fails.
   Expect: `ok: true`. To run one step by hand, run its whole `bash` block in one shell.
4. Judge the result's `data` in one turn, then act on it:
   - Open each file in the `evidence` of each `data.judge` item, and decide whether its `text`
     holds. Compare the app, and the page in `data.final`, with `data.endState`.
   - When `journey run` failed with `check-failed`, read `data.stop`: the command that stopped the
     journey is at `line` and `shell`, what it returned is in `error` and `data`, and the prose of
     its step is in `expect`.
   - When the journey passed, each judge item holds and the end state matches, go on to step 5.
   - When your change broke the feature, fix the package, run `bun verify up --restart` and
     `bun verify doctor`, and run `journey run` again.
   - When your change means to change the journey or the end state, fix the feature's file, run
     `bun verify lint`, and run `journey run` again.
   - In any other case, such as a bug your change did not cause, skip `done`. List the feature in
     your reply with the end state you expected and the `data` you got.
5. Once the end state matches in step 4, run `bun verify done`. Expect: `ok: true`. `done` never
   reads the end state. It fails with `check-failed` until a journey command that touches the app,
   or that the feature's `commands` field lists, succeeds. It also fails while the feature's last
   `journey run` in this run failed.
6. Repeat steps 3 to 5 for each changed feature. Finish each edit to a feature's files before its
   `done`, so the verdict covers your final code. An edit after `done` makes the verdict `stale`.
   The gate still passes a stale verdict, and the report marks it verified at an earlier state.
7. Run `bun verify report --human` to read the report. Expect: each changed feature shows as
   verified, or as verified at an earlier state.
8. Run `bun verify down`. Do it before you push, so the app does not hold memory while the push's
   git hook runs. `publish` uploads files and writes the report, and does not need the app.
9. Push the branch. When no PR is open for it, open one: without an open PR, `publish` fails and
   writes nothing.
10. Check that `CLOUD_FILES_URL` and `CLOUD_FILES_TOKEN_REF` are set. When either is empty, stop and
    report it as a blocker. `CLOUD_FILES_URL` is the file host that takes the evidence files.
    `CLOUD_FILES_TOKEN_REF` is the 1Password `op://` reference to the upload token. Never run
    `op read` on its own: it prints the token.
11. Publish the report. Read the token in a subshell, so it never sits in your shell. Because `&&`
    joins them, a failed `op read` stops the command before `publish` runs:

    ```bash
    (CLOUD_FILES_TOKEN="$(op read "$CLOUD_FILES_TOKEN_REF")" && export CLOUD_FILES_TOKEN && bun verify publish)
    ```

    To write to a PR other than the branch's own, add `--pr <number>`. When `op read` fails, stop
    and report it as a blocker. Expect: `ok: true`, and `data.action` of `created`, `replaced` or
    `unchanged`. `publish` writes the report into the PR's description. The CI verify gate reads
    only that description, so it never sees a verdict you did not publish. After a later edit or
    rebase, publish again, so the report marks each stale verdict. You do not need to run the
    journey again.

## Read the envelope

Each command prints one JSON envelope as its last line, or text with `--human`. Read `ok`, then
`data` on success, or `error.code` and `error.hint` on failure.

Add `--brief` to print one short line instead. Use it when you only need to know whether the command
passed. The line holds:

- `ok`, then `error.code` and `error.message` on failure, or `data` on success, each cut at 200
  characters;
- `truncatedPath`, when the data was too large;
- the evidence count.

`--brief` leaves out `error.hint`. Run the command again without `--brief` to read the hint.

- `check-failed`: when `journey run` or `done` failed, follow step 4 of
  [Check a change](#check-a-change). Else read the files in the envelope's `evidence`.
- `usage`: fix the command; `--help` shows its flags.
- `read-only`: leave the write undone, skip `done`, and list the write in your reply.
- `doctor-required` or `not-running`: run the commands in `error.hint`, then the journey.
- `environment`: fix the problem on this machine, such as a missing browser, and retry.
- `internal`: report the command and `error.message`. The CLI has a bug.
- `timeout`: retry once with `--timeout-ms` set to twice the `durationMs` of the envelope that timed
  out, and report a second timeout.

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
declares each feature's `paths` and the `.ignore` globs. A change to the core paths marks only the
smoke features, `cli` and `core`, changed. `done` records a verdict only after a journey command
passes that touches the app or that the feature's `commands` field lists. So when a feature's
journey never touches the app, list the journey's commands in that field. CI runs `bun verify lint`
and the gate, but no journey, so run each journey yourself. When you edit this skill or a feature
file, follow the skill steps in [AGENTS.md](../../../AGENTS.md), and give their proof in the PR.

<!-- /repo -->

- When your change alters a feature's end state on purpose, fix the feature's file in the same PR.
- A feature file needs `## Journey`, whose first `bash` line is `bun verify use --feature <name>`,
  and `## End state`. Write the journey as numbered steps that check each value with a check flag,
  such as `--expect-data`, or with a bash test on a `--get` value, and add a `judge` line after each
  screenshot to look at. [Check flags](../../../docs/reference/check-flags.md) lists the flags.
- After you change the registry, write `references/features.md` with
  `bun verify features --markdown --get markdown > .agents/skills/verify/references/features.md`.
- Make each changed file match a feature's `paths` or an `.ignore` glob. In
  [`build-feature-files.ts`](../../../packages/shop-example/src/feature-files/build-feature-files.ts),
  add a new package's folders to the core paths, to a feature's own paths or to the ignore list.
  `bun verify lint` and the gate fail on a path that no list holds.
- Then run `bun verify lint`, and fix each failure. When it fails with check `template`, run
  `bun verify guide maintain`, and follow its steps to upgrade the skill to the template that
  `bun verify guide template` points at.

**Reply:** the PR link that `bun verify publish` returned in `data.pr.url`, or the blocker that
stopped you before `publish`, and each feature you could not verify, with the command that failed
and its `error.code`, or the end state you expected and the `data` you got.
