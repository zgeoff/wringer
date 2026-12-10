# runs

The core, `@wringer/core`, starts and stops the app of a target, keeps the state of each run in
`.wringer/`, and tells an agent when the run is not fit to check a change on.

## Sub-features

- launch: `up` starts a launch target's app and returns its endpoints. `down` stops the app and each
  service the run started, such as the MCP server.
- restart: `up --restart` stops the run and starts a new one, on the worktree's code as it is now.
- attach: `attach` starts a run on an app that wringer did not start, and `detach` ends the run and
  leaves the app running.
- doctor: `doctor` runs each driver's check and each check of the registry, and returns `passed`.
- pointers: `use --target` and `use --feature` save the target and the feature for later commands,
  and `status` shows them with the run, the doctor state and the evidence folder. `status` shows
  `crashed` for a run whose supervisor no longer answers. `use --target` without `--feature` keeps
  the feature, and warns with `feature-kept` when the target changed.
- skill edits: an edit under the verify skill's folder leaves the app's tree as it was, so `doctor`
  and `done` give no `stale-app` warning for it.
- warnings: a command that drives the app warns with `no-doctor` or `doctor-failed` until the doctor
  passes. `doctor` and `done` warn with `stale-app` after an edit to the worktree outside the verify
  skill. Each command still runs.
- refusals: a command that needs a run fails with `not-running` when there is none, and a write on a
  read-only target fails with `read-only`.

## How a user reaches it

- An agent runs these commands around every check. The `local` target launches the shop example, and
  the read-only `demo` target attaches to a shop that the agent starts.

## How to drive it

```wringer
bun verify use --target local
bun verify up
bun verify status
bun verify doctor
bun verify action place-order
bun verify up --restart
bun verify down
```

- Run a command that drives the app, such as `action place-order`, between `up` and `doctor` to see
  a warning in `warnings`.
- To see `stale-app`, add a blank line to a file under `packages/` while the app runs, run `doctor`,
  and undo the edit.
- To drive `attach` and `detach`, start a shop and attach to `demo`, as "Drive this app" in
  `SKILL.md` says.

## Gotchas

- When you drive `down` or `up --restart`, do it before your other checks. After `down`, run `up`
  and `doctor` again before you drive anything else.
- `use --target` holds for every later command in this worktree. Run `bun verify use --target local`
  after you leave `demo`.
- A change to how a command is dispatched reaches every command. Drive one command of each kind your
  change touches: a built-in, a driver command, an action and a repo command.
