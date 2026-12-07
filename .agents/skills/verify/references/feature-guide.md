# guide

`bun verify guide` prints the guide for adding a verify CLI to a repo, which `@wringer/gunshi` ships
with a template for the repo's verify skill.

## Sub-features

- topics: `guide` lists the topics, each with a one-line summary.
- topic: `guide <topic>` returns the topic's text in `data.text`, with the version of the installed
  `@wringer/gunshi`.
- template: `guide template` prints the path of the installed template folder.
- unknown-topic: a topic the guide lacks fails with `usage`, and the hint lists the topics.
- shared-rules: the rules under "What counts as proof" and "Keep the map true" stand in the same
  words in the template's `SKILL.md` and in the topics `create`, `maintain` and
  `fresh-subagent-brief`.

## How a user reaches it

- An agent runs `bun verify guide <topic>` in a repo with a verify CLI, or
  `bunx wringer-gunshi guide <topic>` in a repo without one. Neither needs a run.

## How to drive it

```wringer
bun verify guide
bun verify guide create
bun verify guide maintain --human
bun verify guide template
```

- With `--human`, a topic prints as the Markdown an agent reads. Read the part your change touches
  there.
- To see the `usage` failure, ask for a topic the guide lacks, such as `bun verify guide nope`.

## Gotchas

- An edit under `packages/gunshi/guide/template/` changes the template's hash. `bun verify lint`
  then fails with check `template` until this skill, the shop's skill and the template's own
  `SKILL.md` record the new hash.
- A test compares the shared rules. Change a rule in the template and in each of the three topics,
  in the same words.
- `done` records a verdict only in a run, so start one for the verdict even though `guide` needs
  none.
