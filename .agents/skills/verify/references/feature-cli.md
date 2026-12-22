# cli

The CLI, `@wringer/gunshi`, turns a command line into a command of the registry, and prints the
command's result as a JSON envelope, as text, or as one short line.

## Sub-features

- help: `--help` on the CLI, a group or a command lists the commands or the flags. It marks each
  command `[read]` or `[write]`, names each group's commands, and describes each flag.
- flags: each argument of a command's schema is a flag or a positional. A wrong flag or value fails
  with `usage` and exit code 2.
- output: a command prints one JSON envelope as its last line, text with `--human`, or one short
  line with `--brief`. `--no-human` turns `--human` off, and `--no-brief` turns `--brief` off.
- get: `--get <path>` prints the value at a path of the data, such as `rows[0].id`.
- check-flags: `--expect-data` fails the command with `check-failed` when the data differs from the
  JSON it is given.
- exit-codes: the exit code follows `error.code`, as the "Read the envelope" section of `SKILL.md`
  lists.

## How a user reaches it

- An agent types `bun verify <command>` with flags. Every command of every feature goes through the
  CLI.

## How to drive it

```wringer
bun verify --help
bun verify orders count --help
bun verify orders count
bun verify orders count --human
bun verify orders count --brief
bun verify orders count --get orders
bun verify status --get endpoints.web
```

- To see a `usage` failure, run `bun verify orders count --nope`. Expect exit code 2.
- To see a boolean flag refuse a value, run `bun verify orders count --brief=false`. Expect `usage`,
  with `--no-brief` in `error.issues`. Then run `bun verify orders count --no-brief`. Expect
  `ok: true` and the JSON envelope.
- To see a check flag fail, pass `--expect-data` a count the shop can't hold, such as
  `'{"orders":-1}'`. Expect exit code 1 and `check-failed`.

## Gotchas

- `--brief` cuts each field at 200 characters and leaves out `error.hint`. It prints each warning in
  the `data.warnings` of `lint` whole.
- Give each boolean flag once, in one of its two forms: `--brief --no-brief` fails with `usage`.
- Write a negative number with `=`, as in `--timeout-ms=-1`, or the CLI reads it as a flag.
- `lint` parses each command of this skill with the same parser. After a change to parsing, run
  `bun verify lint` as well.
