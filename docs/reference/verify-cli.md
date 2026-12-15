# The verify CLI

Read this page to run the verify CLI, to add one to a repo, or to run `lint` in CI. A repo with no
verify CLI starts with the [guide](#guide); `lint` then keeps the features and the skill true.

Run it as `bun verify.ts <command>`, for example `bun verify.ts up` or `bun verify.ts action <name>`
for an action the registry declares. Where this page writes `bun verify`, it means the `verify`
script that a repo usually gives that file. The CLI lists the built-in commands, such as `up`,
`doctor` and `lint`, beside the commands that the registry declares and that its drivers add. A
registry can't declare a command named `lint`: `runVerify` throws `Two commands share the name`, as
`build()` does on any duplicate name.

`skill` is the path, from the repo root, of the folder that holds the repo's verify skill: the
Markdown that tells the repo's agents how to use each feature. `lint` reads that folder. The path
defaults to `.claude/skills/verify`.

`env` is the source of the values of the registry's declared secrets: a record, or a function that
gets an `AbortSignal` and returns one. `up` and `attach` read it once into the run's secrets file,
in place of the process env. [Declared secret source](./declared-secret-source.md) has the rules.

## Guide

The package ships a guide in `guide/`. It walks an agent through adding a verify CLI, a registry and
a verify skill to a repo, and through the checks that prove them. Its `template/` folder holds the
example files for the repo's own verify skill, which the agent writes.

The CLI prints the guide of the installed version, so no copy in the repo goes stale.
`bun verify guide` prints the version and the topics, and `bun verify guide create` one topic. A
repo with no verify CLI yet runs `bunx --package @wringer/gunshi wringer-gunshi guide`. An unknown
topic fails with `usage`, and its hint says to run `guide` with no topic to list them.
`guide template` prints the absolute path of the installed template folder, to copy from. `--human`
prints a topic's text alone.

## lint

`bun verify.ts lint` checks the features and the verify skill with no running app, so CI can run it
on a fresh checkout. It returns each failure in `data.failures` and each warning in `data.warnings`,
as a check, a place and a problem. It exits with code 1 and `check-failed` on any failure:

| Check           | Fails on                                                                                                                                      |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `command`       | a line of a `wringer` code block that is not one whole command the CLI takes, or a CLI line in another code block that the CLI would refuse   |
| `feature-file`  | a missing or orphaned `references/feature-<name>.md`, a feature file that is not shaped as a map, or a `bash` or `sh` block in a feature file |
| `feature-table` | a missing `references/features.md` in the skill folder, or one that differs from `features --markdown`                                        |
| `registry`      | a target that sets `evidence: 'upload'` while the registry has no upload hook                                                                 |
| `template`      | a missing `SKILL.md`, a frontmatter without `metadata.wringer-template` or `metadata.wringer-command`, or another template hash               |

A feature file is shaped as a [map](./terms.md#map) when it has one `#` title equal to the feature's
name, text between the title and the first section, and exactly the sections `Sub-features`,
`How a user reaches it`, `How to drive it` and `Gotchas`, in that order.

The `command` check reads two kinds of code block:

- In a `wringer` block, in any file of the skill, each line is one whole command, a blank line or a
  `#` comment. A line fails when it holds a pipe or another shell operator, a redirect, a variable,
  a substitution or an arithmetic expansion, or when it does not start with the words of
  `metadata.wringer-command`. A line fails too when it holds, outside quotes, a `*`, `?` or `[`, or
  a `~` that the shell expands. `lint` then runs the line through the CLI's parser and the command's
  argument schema, so a command or a flag that the registry lacks fails. A feature or a target that
  the line names must be one the registry declares.
- In any other code block of `SKILL.md` and of each reference that is no feature file, `lint` checks
  each line that calls the CLI. It reads the words up to the first shell operator, so `status | cat`
  passes as `status`.

In a feature file, a `wringer` block inside a list or a block quote fails the `feature-file` check,
and so does one whose opening line starts with spaces. `lint` reads each line of a block inside a
block quote with its `>` marker, so it checks no command of a `bash` block there.

`lint` passes with a warning of check `script` where a feature file reads like a test: on a
`wringer` block of more than 8 lines, on a numbered list, and on a line with `--expect-data` and no
wait flag such as `--wait-ms`. `--brief` and `--human` print each warning whole, when `lint` passes
and when it fails.

The `maintain` guide topic says how to fix a map and how to upgrade the template.

## Behaviour

- In JSON mode, each command prints one JSON envelope. A streaming command, such as `doctor`, prints
  its NDJSON events first.
- Every command prints JSON unless you give `--human` or `--brief`, and the last of the two wins.
  `--human` prints text for a person, and `--brief` prints one line and no events. The CLI has no
  `--json` flag, and refuses one with a usage error unless the command declares its own.
- An unknown flag, a flag of the wrong type or arguments that fail the command's schema end in a
  `usage` envelope and exit code 2. So does a second use of a flag that takes one value, a flag with
  no value after it, a missing positional, and a value given to `--help` or `--version`. Write
  `--label ''` to pass an empty value.
- A `usage` envelope lists each problem of the command line in `error.issues`, as the
  [core page](./core.md#the-envelope) describes. `error.hint` names the `--help` command that shows
  the arguments. With `--human`, the CLI prints each issue on a line of its own, such as
  `--degrees: Give it a number.` With `--brief`, it prints each issue of several as `error.issue=`.
- Write a negative value with `=`, as in `--degrees=-15`. The parser reads `--degrees -15` as two
  short options, and the flag's issue gives the joined form. Put a negative positional after `--`,
  as in `lean -- -15`.
- A flag of an object or a list of objects takes JSON text, such as `--address '{"town":"Hollin"}'`.
- When a command's arguments are a union or an intersection of objects, each branch's fields are
  flags.
- Every command takes `--target`, `--feature`, `--timeout-ms`, `--human`, `--brief` and the
  [check flags](./check-flags.md). A command may declare its own argument named `target`, `feature`,
  `timeoutMs` or `json`. Each of the first three takes the global flag's place for that command.
  `use --target` sets the target for later commands, and `--timeout-ms` also sets the ready wait of
  `up` and `attach`.
- The CLI throws when it starts if a command declares an argument named `get`, `expectData`, `human`
  or `brief`, in any case that makes the same flag, such as `expect-data`. It throws too when a
  command's arguments make no flags: two arguments with one flag name, a positional the arguments
  lack, or a list positional before another. The error names the command.
- `--help` and `--version` print text.
- `--help` marks each command `[read]` or `[write]`, so a reader sees which commands a read-only
  target refuses. A command whose arguments decide, such as `db query`, shows `[read or write]`.
- The script starts itself again, detached, as the run's supervisor, so `up` and `attach` need no
  separate daemon.
