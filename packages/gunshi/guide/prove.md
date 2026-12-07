# Prove

Prove the verify CLI, its registry and its skill work before the PR

Prove that the verify CLI, its registry and the repo's `verify` skill work before you ask for review
of the PR that adds them.

- Make every change to the registry and the `verify` skill before step 2, and commit them. A verdict
  names the commit it was recorded at, and the report says how far that commit is behind the head.
- When the fresh subagent names a gap, follow the brief's topic. When another step fails because the
  `verify` skill, the registry or the CLI code is wrong, fix it, and start again at step 1.
- For each step, put its command and the output lines its "Expect" lists in the PR description,
  under `## Verification`. Add the heading when the PR template lacks it.

## Steps

1. Run `bun verify use --target local`, then `bun verify up`, then `bun verify doctor`. Expect: the
   doctor's last JSON line has `ok: true` and `data.passed: true`. Then run `bun verify down`.
2. Prove that a fresh agent can check a change with the skill alone:
   1. Make a small change to the repo's app that a user can see, such as one more word in a message
      that a page shows. Keep each name that a command in a map finds an element by, such as a
      button's name, and each text that a command waits for, so the map's commands still run. Leave
      the change in the working tree, with no commit.
   2. Send the brief of `guide fresh-subagent-brief` to a new subagent, with the skill and that
      change. Follow that topic until one subagent finds the feature in the index, drives what the
      change touches, records a verdict with its claim, and names no gap in the skill or the map.
   3. Expect: its reply, with exit code 0 from `done`, text in `data.verdict.checked` that names
      what the change touches, and no gap but a place where a map differs from the app only because
      of the change. Put in the PR the feature, the exit code, `ok`, `data.verdict.checked` and
      `warnings`.
   4. Undo the change to the app, and keep each fix you made to the skill or a map: a fix describes
      the app without the change. Check that `bun verify status` shows no run. The verdict stays in
      `.wringer/`, for the report of step 5.
3. Check that the CLI warns when the app runs older code than the worktree holds:
   1. Run `bun verify up`, then `bun verify doctor`. Expect: `data.passed: true`, and an empty
      `warnings`.
   2. Add a blank line to a file the app runs, such as a page.
   3. Run `bun verify doctor` again. Expect: `data.passed: true`, and a warning in `warnings` with
      `code` `stale-app`.
   4. Undo the edit, and run `bun verify down`.
4. When the Targets section of the `verify` skill lists a read-only target, check that it refuses a
   write. Skip this step when it lists none.
   1. Start the instance the target attaches to, as the skill says. Use an instance you may lose
      data on, in case the refusal is broken.
   2. Run `bun verify use --target <target>`, then `bun verify attach`, then `bun verify doctor`.
   3. Run one command that `--help` marks `[write]`, such as a write action. Expect: exit code 3 and
      `error.code` `read-only`.
   4. Run `bun verify detach`, then `bun verify use --target local`.
5. Run `bun verify report --human` to read the report locally. Expect: a block for the feature that
   the subagent checked, with a tick, the subagent's words and the table of its commands. When the
   block shows a warning sign, read its warning, put it right, and start again at step 1. Otherwise
   push the branch and open its PR. Then run `bun verify publish`. Expect: `ok: true`. It writes the
   report into the PR description.
