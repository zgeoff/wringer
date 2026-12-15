# 0002: A journey is a bash script

- Date: 2026-12-01
- Status: superseded by [0004](./0004-wringer-helps-agents-check-their-own-work.md)

This record uses the words the [terms](../reference/terms.md) page defines: command, feature,
journey and run.

## Decision

`bun verify journey run <feature>` runs the `bash` blocks of a feature file as one bash script that
stops at the first failing command. A journey's lines are plain shell lines, which an agent also
runs by hand. A shell variable set from `--get` carries a value to a later command, and each
mechanical check is a flag that makes its command fail, such as `--expect-data` or
`--until-no-text`, or a bash test.

## Why

- The same lines run by hand and in the runner, so an agent learns one tool.
- bash already has variables, tests and loops, so wringer keeps no grammar, parser or checker of its
  own for them.
- A check flag fails its command the same way whoever runs it.

## Rejected alternatives

- **Comment lines that check values,** such as `# wringer:expect data.replies = 4` under a command.
  They add a small language of paths, operators and regexes, which wringer would have to parse, lint
  and keep, and agents would find new ways to write it wrong.
- **YAML blocks of checks after each `bash` block.** A check points at its command by position, and
  inserting a command moves the check onto another command.
- **Checks only in the prose, read by the agent.** The agent reads each result in its own turn,
  which is the cost the runner removes.

## Consequences

- An agent that runs a step by hand runs its whole block in one shell, because a variable set in one
  shell is gone in the next.
- `lint` parses each journey's script as bash to find each `bun verify` call and check its
  arguments.
