# The core package

`@wringer/core` builds the registry and runs every built-in command. The
[core README](../../packages/core/README.md) shows the builder.

## The envelope

In JSON mode, every command writes one JSON envelope, and a streaming command writes NDJSON events
before it. The envelope carries `wringer: 1`, so check the version before you read the rest. Core
exports the envelope's zod schema as `envelopeSchema`, and its JSON Schema as
`@wringer/core/envelope.schema.json`.

## Actions and commands

Each action and command takes `effect: 'read' | 'write'`, which defaults to `write`.

## Read-only targets

Each driver client and exec refuses a write on a read-only target with `read-only` and the target's
hint. A target's driver config lists the writes it grants.

## Secrets

`.secret(...envNames)` names the environment variables that hold the repo's secrets. Core replaces
every known secret with `[redacted:<name>]` in text evidence, the envelope and the run log, and
checks each file again before `report` uploads it. Core keeps binary evidence, such as a screenshot,
as it is.

## Globs

`extra`, `paths` and the ignore globs all match with `Bun.Glob`. Any path an ignore glob matches
counts as no change, even when a feature owns it too.

## Run state

Run state lives on disk: `state.json` holds pointers, and each run's `log.ndjson` holds its events.

## Hosts

Exec runs on one of two hosts: `local()`, and `ssh()` with an argv prefix in layers, quoted once per
shell layer. Each host also follows a long-running command, such as `tail -F`, line by line.
