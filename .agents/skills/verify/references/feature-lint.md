# lint

`bun verify lint` checks the registry and the verify skill against each other with no running app,
and `bun verify features` prints the registry's features and the index of them.

## Sub-features

- command: `lint` fails a line of a `wringer` block that is not one whole command the CLI takes, and
  a CLI line in another code block of `SKILL.md` or a reference that the CLI would refuse.
- feature-file: `lint` fails a feature with no file, a file with no feature, a file without the four
  sections of a map in order, and a `bash` block in a feature file.
- feature-table: `lint` fails when `references/features.md` differs from what `features --markdown`
  prints.
- template: `lint` fails when the skill records another template hash than the installed one.
- script: `lint` passes with a warning when a feature file has a `wringer` block of more than 8
  commands, a line with `--expect-data`, or a numbered list.
- features: `features` lists each feature with its summary, its area and its file, and `--markdown`
  adds the index, grouped by area in the registry's order.

## How a user reaches it

- An agent runs `bun verify lint` after it edits the skill, a feature file or the registry, and CI
  runs it on each pull request. Both commands run without `up`.

## How to drive it

```wringer
bun verify lint
bun verify lint --human
bun verify features
bun verify features --markdown --get markdown
```

- To see a failure or a warning, edit a feature file of this skill, run `lint`, and undo the edit. A
  pipe in a `wringer` line fails `command`, a `## Journey` heading fails `feature-file`, and a
  numbered list warns with `script`.
- `lint` returns its failures in `data.failures` and its warnings in `data.warnings`, each with the
  check, the place and the problem. `lint --brief` and `lint --human` print each warning whole, when
  `lint` fails too.

## Gotchas

- `lint` reads the files of the working tree, tracked or not, so an edit you have not committed
  counts.
- A failed `lint` exits with code 1 and `check-failed`. A warning leaves the exit code at 0.
- `done` records a verdict only in a run, so start one for the verdict even though `lint` needs
  none.
