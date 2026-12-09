# verdicts

The core records an agent's verdict on a feature with `done`, lists the branch's verdicts with
`report`, and writes the report into the pull request with `publish`.

## Sub-features

- claim: `done --checked` records what the agent says it checked, `--not-reached` records what it
  could not reach, and either one is enough. Each text holds up to 1,000 characters, and `done`
  refuses a longer one with the limit in its message.
- commands: the verdict holds the commit, and the report lists the commands that drove the app under
  the feature.
- warnings: `done` warns with `nothing-driven` when no command drove the app, and with `stale-app`
  when the app runs code from before an edit. It records the verdict all the same.
- report: `report` lists the latest verdict of each feature on the branch, and `report --human`
  prints the Markdown that the pull request gets: a folded block for each verdict, with the agent's
  words, each warning and a table of the commands.
- publish: `publish` uploads the evidence, and writes the report under `## Verification` in the pull
  request's description.

## How a user reaches it

- An agent runs `done` after it drives a feature, then `report`, then `publish` once the branch has
  an open pull request.

## How to drive it

```wringer
bun verify use --feature verdicts
bun verify action place-order
bun verify done --checked 'what you checked, and what you saw'
bun verify report
bun verify report --human
```

- `action place-order` gives `done` a command to count, and an evidence file for the report to list.
- Run `done` once for the verdict, after your last drive command, with your own words in place of
  the sample text. It records a real verdict for this feature.
- Publish as [Publish](publish.md) says. To check `publish` without a pull request, run its tests in
  `packages/core`.

## Gotchas

- A later `done` on a feature replaces its verdict in the report, and covers only the commands since
  the one before it. A second `done` with no drive command between the two warns with
  `nothing-driven`, and lists no command.
- The report shows a warning sign on a verdict with a warning, or with no `--checked` text.
- `publish` fails with `check-failed` when the branch has no verdict, and writes nothing without an
  open pull request.
- The report goes into a public pull request. Leave secrets, host names and paths outside the repo
  out of `--checked` and `--not-reached`.
