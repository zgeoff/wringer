# Self-verify

This doc uses the words the [terms](../reference/terms.md) page defines: registry, target, action,
command, doctor, feature, map, verdict, evidence and report.

wringer verifies its own changes with its own verify CLI. The root `bun verify` runs wringer's own
registry, whose features cover wringer's packages: one per driver package, `runs` and `verdicts` for
`@wringer/core`, and `cli`, `lint` and `guide` for `@wringer/gunshi`. To check a change, an agent
drives the features that the change touches: it runs wringer's commands against the shop example, a
small app in `packages/shop-example/`, and records what it checked with `bun verify done`. A PR that
changes a package carries the report. Nothing in CI fails a PR that has none.

```mermaid
flowchart LR
  change[change to a package] -->|"agent reads"| skill[verify skill: the feature's map]
  skill -->|"agent runs"| cli[bun verify: wringer's registry]
  cli -->|"drives"| shop[shop example app]
  cli -->|"done, then publish, writes"| body[PR description]
  body -->|"read by"| reviewer[reviewer]
```

[Verdicts and warnings](./verdicts.md) covers the verdicts, and [PR report](./pr-report.md) covers
how they reach the PR.

## wringer's registry and the shop's

wringer has two registries over the same tree:

- **wringer's own registry**, which the root `bun verify` runs. It lives in the shop example
  package, because it reuses the shop's targets, its seed action and its doctor check. That package
  is private, so the registry ships to no one.
- **The shop's registry**, the example that a repo copies to start its own. Its features cover only
  the shop app.

In wringer's registry, each driver package, such as `@wringer/http`, is one feature. Every command
runs through `@wringer/core` and `@wringer/gunshi`, so a change to how either one dispatches or
parses a command touches `runs` or `cli`, whichever feature the command belongs to.

wringer's `local` target uploads its evidence to the file host in `CLOUD_FILES_URL`, so a reviewer
can open each file from the PR. The shop's `local` target keeps its evidence on the machine, the
default for a repo's first registry.

## The skill and the guide

An agent checks a change from wringer's verify skill, in `.agents/skills/verify/`. The skill has one
`references/feature-<name>.md` file per feature, the feature's [map](../reference/terms.md#map), and
`references/features.md`, the index that lists the features by area. `lint` reads the skill folder,
and starts no run. [The verify CLI](../reference/verify-cli.md#lint) lists what it fails and what it
warns of.

Write the index with `bun verify features --markdown --get markdown`. `lint` fails when the file is
missing or differs from that output. With the index in its own file, `SKILL.md` stays the same
length however many features the repo has.

The guide is the text that teaches a repo how to build its verify CLI and its verify skill, and it
ships in `@wringer/gunshi`. `bun verify guide` prints it from the installed package, so the text an
agent reads always matches the installed version. The guide holds a template for a repo's verify
skill. A repo's skill records the template it came from as a content hash in the
`metadata.wringer-template` line of its frontmatter. When that hash differs from the installed
template's hash, `lint` fails, gives the installed hash, and tells the agent to run
`bun verify guide template`, which prints the path of the installed template folder.

The template holds the rules under "What counts as proof", in `SKILL.md`, and "Keep the map true",
in `references/edit-the-skill.md`, once. The `create`, `maintain` and `fresh-subagent-brief` guide
topics name those sections and copy none of their rules, so the rules can't drift apart, and a test
fails when a topic copies one. An edit to the template changes the hash, so after a release that
edits the template, `lint` fails in every repo that uses wringer until its skill is upgraded.

The shop's verify skill sits in `packages/shop-example/verify-shop/`. It's the worked example of the
template, and `verify-shop.test.ts` runs the shop's `lint` over it. In this repo, an agent loads
wringer's own verify skill to check a change to a package, and the shop's skill only to check a
change to the shop example.

## CI

CI runs `bun verify lint` on each PR, as the `verify:lint` script that `.github/ci.yml` lists. It
needs no running app. CI drives no feature and reads no verdict.
