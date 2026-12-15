# Verdicts and warnings

Read the [terms](../reference/terms.md) page for the words this doc uses: registry, target, command,
feature, run, doctor, verdict, warning, evidence and report.

An agent that changed a feature drives it on a running app, then runs
`bun verify done --checked '<what it checked>'`. `done` records a verdict: the agent's own words,
the commit, and the lines of the run log that hold the commands the agent ran for the feature. A
verdict is the agent's claim. wringer never judges whether the feature works, and nothing in CI
reads a verdict. A reviewer reads the claim, and the commands and evidence beside it, in the
[PR report](./pr-report.md).
[Decision 0004](../decisions/0004-wringer-helps-agents-check-their-own-work.md) records why.

```mermaid
flowchart LR
  up["up or attach"] -->|"records the tree or the revision"| log[run log]
  drive["commands that drive the app"] -->|"one envelope each"| log
  log -->|"done reads the feature's lines"| verdict[verdict]
  agent["the agent's words"] --> verdict
  checks["the checks done makes"] -->|"warnings"| verdict
  verdict --> report[report]
```

## Warnings

A warning tells the agent that a result may mean less than it looks. It never fails a command: `ok`
and the exit code stay as they were. Each envelope lists its warnings in `warnings`, each with a
`code`, a `message` and a `hint` that holds the command that puts the warning right.

| Code               | Where                              | When                                                                                |
| ------------------ | ---------------------------------- | ----------------------------------------------------------------------------------- |
| `no-doctor`        | a command that drives the app      | the doctor has not run on the run                                                   |
| `doctor-failed`    | a command that drives the app      | the last doctor on the run failed                                                   |
| `stale-app`        | `doctor` and `done`, launch target | the worktree differs from the tree the app started from                             |
| `revision-differs` | `attach`, `doctor` and `done`      | the deployment runs another commit than the worktree, or its revision can't be read |
| `nothing-driven`   | `done`                             | no command drove the app for the feature since the feature's last `done`            |
| `feature-kept`     | `use --target`                     | the target changed and the feature from before stays current                        |

`done` stores its warnings in the verdict, and the report shows them. The report gives a verdict a
tick only when it has `checked` text and no warning.

## What a run records

On a launch target, `up` records the tree of the worktree when the app starts. wringer copies the
repo's index into a scratch folder, stages every file there that `.gitignore` does not hide, and
writes the tree. wringer leaves the state folder and the verify skill's folder out of the tree. The
repo's own index and its staged changes stay as they were. `doctor` and `done` read the tree again,
and warn with `stale-app` when the two differ. A dirty submodule fails `up` with `environment`,
because git cannot stage its content.

On an attach target that declares `revision`, a function in the registry that returns the commit the
deployment runs, `attach` calls it once the run is ready, and records the commit in a
`revision-read` event of the run's log. The call goes through the run's driver clients, which exist
only from then on, so the `run-started` event holds no revision. When the call fails, `attach` warns
with `revision-differs` and the run holds no revision. `doctor` and `done` call it again, and warn
with `revision-differs` when it changed, when it differs from the head of the worktree, or when the
call fails.

A command that drives the app reads no file of the worktree and no git index, so a warning never
slows a drive. Each such command reads only the run's state to pick `no-doctor` or `doctor-failed`.

## What `done` records

`done` takes `--feature`, or the feature that `use --feature` set, with `--checked`, `--not-reached`
or both. It refuses with `usage` when both texts are missing or the feature is unknown, and with
`not-running` when the target has no run. It never refuses over what the agent drove.

The verdict holds:

- the feature, the run, the time of `done`, and the target with whether its evidence uploads or
  stays local;
- `checked` and `notReached`, the agent's words, scrubbed of the run's secrets;
- the commit and the branch of the worktree, and whether the worktree had uncommitted changes;
- `deployedRevision`, the commit that the `revision` function of an attach target returned at
  `done`, or null when the target has none or the call failed;
- `covers`, the first and last line of the run log that the verdict covers. It starts after the
  feature's last `done` on the run, so a second verdict covers only what the agent ran since;
- the evidence of the commands in those lines;
- the warnings.

The report builds the feature's command table from the envelopes in those lines that drove the app
and whose feature is the verdict's, or is unset. A failed command stays in the table.

## Old state

wringer skips a verdict file of an older shape when it reads the verdicts, so an upgrade never
breaks a repo. A run that an older version of wringer started is only stopped: `down` or `detach`
ends it, and every other command on that target refuses with `not-running` and a hint that names the
two commands to run.

`build()` throws on a registry that still makes a builder call, or sets a feature field, that went
with the gate, so a stale registry fails at once. Its hint names the `create` guide topic, which
says how to rewrite the feature files.
