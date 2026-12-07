---
name: verify
description:
  'Checks a change to a wringer package by running its feature through the real verify CLI against
  the shop example app with `bun verify`, and records the verdict. Load it before you check a change
  to a `@wringer/*` package, drive a feature, or put the verdicts in a PR.'
metadata:
  wringer-template: 'sha256:0426214c7a98'
  wringer-command: bun verify
---

# Verify wringer

Use `bun verify` to start the shop example app, drive each feature your change touches through the
real CLI, and record a verdict that says what you checked. Put the report in the PR with step 10 of
[Check a change](#check-a-change), and hand back the PR link and each feature you could not check.
When a blocker stops you before `publish`, hand back the blocker.

## Key rules

- [Check a change](#check-a-change): read the feature's file, start a run, drive what your change
  touches, and run `done` with what you checked; then end the run, push and publish with the upload
  token read in a subshell.
- [Read the envelope](#read-the-envelope): branch on `error.code`.
- [Commands](#commands): `bun verify --help` lists every command.
- [Edit the skill and the registry](#edit-the-skill-and-the-registry): fix a feature's file in the
  PR that changes the feature's end state, and run `lint`.

## References

- [Features](references/features.md): to find a feature's file. Read that file before you drive the
  feature.

## Check a change

1. In [Features](references/features.md), find the feature of each package your change touches, and
   each feature your task names. A change to `@wringer/core` or `@wringer/gunshi` touches `core` and
   `cli`. Read the file of each feature.
2. Run `bun verify use --target local`, `bun verify up` and `bun verify doctor`. Expect: `doctor`
   returns `data.passed: true`. `up` starts a run, which lasts until `down`. Drive every feature on
   `local`: each journey writes, and the read-only `demo` target refuses writes. `use` saves the
   target in this worktree's `.wringer/` folder, so it holds in a new shell or session.
3. Run `bun verify use --feature <feature>`. Then drive what your change touches: run the commands
   of the feature file's `## Journey` that reach it, block by block in order from the repo root, and
   any other command that shows the change works. A block may use a variable that an earlier block
   set: when your shell keeps no variables between commands, run those blocks as one command.
   Compare the app with the file's `## End state`, and open each file a command lists in `evidence`.
4. Act on what you saw:
   - When the feature works, go on to step 5.
   - When your change broke the feature, fix the package, run `bun verify up --restart` and
     `bun verify doctor`, and drive the feature again.
   - When your change means to change the journey or the end state, fix the feature's file, run
     `bun verify lint`, and drive the feature again.
   - In any other case, such as a bug your change did not cause, go on to step 5, and say in
     `--not-reached` what you could not check and why.
5. Record the verdict:
   - Finish each edit to the packages first. After an edit, run `bun verify up --restart` and drive
     the feature again: the app still runs the code from before the edit, and `done` warns with
     `stale-app`.
   - Run `bun verify done --checked '<what you checked, and what you saw>'`. Add
     `--not-reached '<what you could not check, and why>'` when there is any, or pass it alone when
     you checked nothing. Each text holds 1,000 characters at most. The report prints your words in
     a public PR, so leave out secrets, host names and paths outside the repo.
   - Expect: `ok: true`. Read `warnings` in the envelope. Each warning has a `hint` with the command
     that puts it right. Run that command, drive the feature again, and run `done` again. A warning
     you leave shows in the report, with a warning sign on the feature.
6. Repeat steps 3 to 5 for each feature from step 1.
7. Run `bun verify report --human` to read the report. Expect: one block for each feature from step
   1, each with a tick. A warning sign means the verdict has a warning, or has no `--checked` text.
8. Run `bun verify down`. Do it before you push, so the app does not hold memory while the push's
   git hook runs. `publish` uploads files and writes the report, and does not need the app.
9. Push the branch. When no PR is open for it, open one: without an open PR, `publish` fails and
   writes nothing. Then check that `CLOUD_FILES_URL` and `CLOUD_FILES_TOKEN_REF` are set. When
   either is empty, stop and report it as a blocker. `CLOUD_FILES_URL` is the file host that takes
   the evidence files. `CLOUD_FILES_TOKEN_REF` is the 1Password `op://` reference to the upload
   token. Never run `op read` on its own: it prints the token.
10. Publish the report. Read the token in a subshell, so it never sits in your shell. Because `&&`
    joins them, a failed `op read` stops the command before `publish` runs:

    ```bash
    (CLOUD_FILES_TOKEN="$(op read "$CLOUD_FILES_TOKEN_REF")" && export CLOUD_FILES_TOKEN && bun verify publish)
    ```

    To write to a PR other than the branch's own, add `--pr <number>`. When `op read` fails, stop
    and report it as a blocker. Expect: `ok: true`, and `data.action` of `created`, `replaced` or
    `unchanged`. `publish` writes the report into the PR's description, and fails with
    `check-failed` when the branch has no verdict. After a later commit or rebase, publish again, so
    the report says how far each verdict's commit is behind the head.

## Read the envelope

Each command prints one JSON envelope as its last line, or text with `--human`. Read `ok`, then
`data` on success, or `error.code` and `error.hint` on failure. Then read `warnings`: what the
command saw that may make its result mean less, such as a doctor that has not passed. A warning
never changes `ok` or the exit code.

Add `--brief` to print one short line instead. Use it when you only need to know whether the command
passed. The line holds:

- `ok`, then `error.code` and `error.message` on failure, or `data` on success, each cut at 200
  characters;
- `truncatedPath`, when the data was too large;
- the evidence count;
- `warning.<code>` and its message, once for each warning.

`--brief` leaves out `error.hint`. Run the command again without `--brief` to read the hint.

- `check-failed`: read `error.message` and the files in the envelope's `evidence`, then follow step
  4 of [Check a change](#check-a-change).
- `usage`: fix the command; `--help` shows its flags.
- `read-only`: leave the write undone, say in `--not-reached` what you could not check, and list the
  write in your reply.
- `not-running`: run the commands in `error.hint`, then drive the feature again.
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
declares each feature's name and summary. CI runs `bun verify lint`, and drives no feature, so drive
each feature yourself. When you edit this skill or a feature file, follow the skill steps in
[AGENTS.md](../../../AGENTS.md), and give their proof in the PR.

<!-- /repo -->

- When your change alters a feature's end state on purpose, fix the feature's file in the same PR.
- A feature file needs `## Journey`, whose first `bash` line is `bun verify use --feature <name>`,
  and `## End state`. Write the journey as numbered steps that check each value with a check flag,
  such as `--expect-data`, or with a bash test on a `--get` value. After each screenshot, say in the
  step's prose what to look for. [Check flags](../../../docs/reference/check-flags.md) lists the
  flags.
- After you change the registry, write `references/features.md` with
  `bun verify features --markdown --get markdown > .agents/skills/verify/references/features.md`.
- Then run `bun verify lint`, and fix each failure. When it fails with check `template`, run
  `bun verify guide maintain`, and follow its steps to upgrade the skill to the template that
  `bun verify guide template` points at.

**Reply:** the PR link that `bun verify publish` returned in `data.pr.url`, or the blocker that
stopped you before `publish`, and each feature you could not check, with the command that failed and
its `error.code`, or the end state you expected and what you saw.
