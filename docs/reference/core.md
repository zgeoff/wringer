# The core package

`@wringer/core` builds the registry and runs every built-in command. Read this page to parse a
command's output or to build on the package. The [core README](../../packages/core/README.md) shows
the builder.

## The envelope

In JSON mode, every command writes one JSON envelope, and a streaming command writes NDJSON events
before it. The envelope carries `wringer: 2`, so check the version before you read the rest. Its
`warnings` list holds each [warning](./terms.md#warning) of the command. Core exports the envelope's
zod schema as `envelopeSchema`, and its JSON Schema as `@wringer/core/envelope.schema.json`.
Validate the envelope with either.

The `error` of a failed command holds a `code`, a one-line `message` and a `hint`. A `usage` error
of a command line also holds `issues`, one per problem. Each issue has a `message`, and names where
the problem is:

| Field        | Holds                                                                           |
| ------------ | ------------------------------------------------------------------------------- |
| `flag`       | The flag as the caller typed it, with its dashes, such as `--degrees`           |
| `positional` | The positional's name, as the help shows it, such as `item`                     |
| `path`       | The place inside a flag's JSON value, or in the arguments when no flag holds it |

With one issue, `message` is that issue on one line, such as `--degrees: Give it a number.` With
several, it counts them, so read `issues` in place of `message`. When `hint` names a command, run
it.

## Actions and commands

Each action and command takes `effect: 'read' | 'write'`, which defaults to `write`.

## Read-only targets

Each driver client and exec refuses a write on a read-only target with the
[`read-only`](./error-codes.md) error code and the target's hint. A target's driver config lists the
writes it grants.

## Secrets

`.secret(...envNames)` names the environment variables that hold the repo's secrets. Core replaces
every known secret with `[redacted:<name>]` in text evidence, the envelope and the run log, and
checks each file again before `publish` uploads it. Core keeps binary evidence, such as a
screenshot, as it is.

## Run state

Run state lives on disk: `state.json` holds pointers, and each run's `log.ndjson` holds its events.

## Hosts

Exec runs on one of two hosts: `local()`, and `ssh()` with an argv prefix in layers, quoted once per
shell layer. Each host also follows a long-running command, such as `tail -F`, line by line.
