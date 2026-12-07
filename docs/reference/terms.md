# Terms

Each term that wringer's docs use for the system as it is now is defined here, and only here. Other
docs link a term to its entry, and the [docs index](../README.md) lists those docs. The entries run
from what a repo writes, through what an agent does, to what a reviewer reads.

A decision record keeps the words of the system it was written for. Fingerprint, gate, journey,
shared glob and ignore list name parts that
[decision 0004](../decisions/0004-wringer-helps-agents-check-their-own-work.md) removed, so this
page has no entry for them.

## Registry

A repo's declaration of what wringer needs to know about it: its targets, drivers, actions,
commands, doctor checks, features, and the secrets the CLI redacts. The repo builds it with
`createWringer` from `@wringer/core`, and `runVerify` from `@wringer/gunshi` turns it into the
repo's verify CLI, which an agent runs as `bun verify <command>`. Each registry has a name, which
the report records.

## Target

A place where the app runs. The verify CLI starts a launch target, such as `local`, and reaches an
attach target, such as a deployed instance, without starting it. The repo marks each target
`read-write` or `read-only` in the registry. On a read-only target, the CLI refuses each write with
the `read-only` error.

## Driver

A package that adds a group of commands for one way to use the app, such as `@wringer/http` and its
`http request`. A driver reaches the app through the target the run uses. Some drivers also run a
service for the length of a run, such as the one that records the app's logs.

## Action

A setup step that the repo writes, such as seeding a record, which an agent runs as
`bun verify action <name>`. Each action declares its effect, `read` or `write`.

## Command

Any verify CLI command. wringer builds in the lifecycle and verdict commands, such as `up`,
`doctor`, `done`, `report` and `publish`. Drivers and the repo add the rest. Each command that a
driver or the repo adds declares its effect, `read` or `write`. A command that declares none is a
write.

## Feature

A named part of the repo that has its own verdict. The registry gives it a name, a one-line summary
and an area, the part of the app it belongs to. The repo's `verify` skill, which tells an agent how
to drive the app, holds one file for each feature, and an index that lists the features by area.

## Map

A feature's file in the `verify` skill. It says what the feature holds, how a user reaches it, which
commands drive it and what misleads, under four fixed sections. An agent reads the map, decides what
its change needs checked, and drives that. A map holds no steps to run in order and no value to
assert: a check that must be exact and repeatable is a test in the repo's own tests.
[The verify CLI](./verify-cli.md#lint) lists what `lint` checks in a map.

## Run

One supervised session on one target. On a launch target, `bun verify up` starts a run and
`bun verify down` ends it. One supervisor process owns the app and every driver service, and writes
the run's events to the run's log. On an attach target, `bun verify attach` starts a run and
`bun verify detach` ends it. The app stays outside the supervisor, which owns only the driver
services.

## Doctor

The checks that show the app and each driver are ready. `bun verify doctor` runs them. A command
that drives the app before they pass still runs, with a warning. A repo check that lists `targets`
runs only on those targets. On any other target, the doctor reports it as `skipped`, and a skipped
check never fails the doctor.

## Verdict

The record that `bun verify done` writes: what the agent says it checked for a feature, and what it
could not reach, with the commit, the target and the commands the agent ran. A verdict is the
agent's claim. wringer never judges it, and nothing in CI reads it.

## Warning

A note on an envelope that a result may mean less than it looks, such as an app that runs code from
before the last edit. A warning has a code, a message and a hint, and never changes whether the
command passed. `done` stores its warnings in the verdict.
[Verdicts and warnings](../architecture/verdicts.md#warnings) lists the codes.

## Evidence

The files and data that a run's commands keep as proof, such as a screenshot or a response body. The
repo sets for each target in the registry whether the CLI keeps the evidence local or uploads it.
`publish` uploads the evidence that the report links to. On a public file host, anyone with an
uploaded file's link can read the file. Set a target to upload only when its data is safe to
publish, such as test data.

## Report

The block in a PR description that shows the latest verdict of each feature on the branch: the
agent's words, the warnings, and a table of the commands with their evidence. `bun verify publish`
uploads the evidence and writes the block into the PR description, and `bun verify report --human`
prints the same block to preview.
