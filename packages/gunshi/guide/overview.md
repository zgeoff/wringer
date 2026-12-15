# Build a verify CLI with wringer

What a verify CLI is, and the steps to add one to a repo and keep it true

Give the repo's agents one way to use its real app and keep the evidence of what they checked. Build
these in the repo:

- a verify CLI on the `@wringer/*` packages, which an agent runs as `bun verify <command>`;
- its [registry](https://github.com/zgeoff/wringer/blob/761579de/docs/reference/terms.md#registry), with
  the targets, the commands and each feature's name, summary and area;
- a `verify` skill, with a feature file for each feature, `references/feature-<name>.md`. The file
  is a map of the feature: what it holds, how a user reaches it, how to drive it, and what misleads.

The [terms page](https://github.com/zgeoff/wringer/blob/761579de/docs/reference/terms.md) defines each
word this guide uses: registry, target, driver, action, command, feature, map, run, doctor, verdict,
warning, evidence and report.

Then prove that the CLI, the registry and the skill work, and wire the checks that keep them true.
Hand back the PR that adds them, with the proof in its description.

## Key rules

- [Topics](#topics): `guide <topic>` prints the commands for each step.
- [Install](#install): add the packages, then read this guide from the CLI at the version the repo
  installs.
- [The template](#the-template): the files to copy, with fixed parts and repo parts.
- [Create](#create): read the repo, write the CLI, the actions and the checks, survey the app, then
  write a map for each feature and the `verify` skill.
- [Prove](#prove): doctor passes, a fresh subagent checks a small change with the skill alone, the
  CLI warns after an edit and refuses a write on a read-only target, and `bun verify publish` writes
  the report into the PR.
- [Maintain](#maintain): `lint` in CI, a map fixed with its feature, and a template upgrade when
  `lint` asks.

## Topics

Run `bunx wringer-gunshi guide <topic>` in a repo with no verify CLI yet, or
`bun verify guide <topic>` in one that has it. Each prints the guide of the installed
`@wringer/gunshi`, so it matches the packages the repo runs.

- `create`: writing the CLI, the registry and the `verify` skill in a repo.
- `prove`: the proof steps and what each shows in the PR.
- `fresh-subagent-brief`: the brief to give the subagent in the prove flow.
- `maintain`: wiring `lint` into CI, fixing a map, and upgrading the template.
- `template`: where the template files are, to copy from.

## Install

```bash
bun add --dev --exact @wringer/core @wringer/gunshi zod
bunx wringer-gunshi guide
```

The second command lists the topics. Read the guide again after each upgrade of `@wringer/gunshi`.

The CLI runs on Bun. When the repo installs packages with another package manager, use it for
`bun add` and `bunx`, such as `pnpm add` and `pnpm dlx`. Also use it in the `verify` skill's
`metadata.wringer-command`, such as `pnpm verify`. The `verify` script in `package.json` still runs
the CLI with `bun`.

## The template

`bun verify guide template`, or `bunx wringer-gunshi guide template` before the repo has a verify
CLI, prints the absolute path of the installed template folder. It holds a working example for an
invented app, Larder:

| File                        | Copy to                                    | Holds                                                             |
| --------------------------- | ------------------------------------------ | ----------------------------------------------------------------- |
| `verify.ts`                 | `scripts/verify/verify.ts`                 | the entry point that calls `runVerify`                            |
| `create-verify-registry.ts` | `scripts/verify/create-verify-registry.ts` | targets, a driver, an action, a command, a check, a feature       |
| `verify/`                   | `.claude/skills/verify/`                   | the repo's `verify` skill, and its feature files in `references/` |

Skip `create-verify-registry.test.ts` in the template: it tests the template inside wringer.

These locations are defaults. When you change one, change each place that refers to it:

- the folder `scripts/verify/`: the `verify` script's path in `package.json`;
- the skill folder: `runVerify`'s `skill` option, a path from the repo root;
- the script name `verify`: the `package.json` script and the skill's `metadata.wringer-command`,
  such as `bun verify`.

In the `verify` skill's `SKILL.md`, the `<!-- repo: conventions -->` block ends at `<!-- /repo -->`
and holds what only this repo knows. Rewrite that block, the frontmatter's `name`, `description` and
`metadata.wringer-command`, and the `#` title. Keep every other line: an upgrade of the template
replaces each one. Put each repo choice, such as where an agent reports a refused write, in a block
or in the repo's code. The repo owns each `references/feature-*.md` whole, and
`references/features.md`, the index that you write from the registry in the `create` topic. Leave
`references/exit-codes.md`, `references/envelope.md`, `references/when-it-goes-wrong.md` and
`references/edit-the-skill.md` unchanged: an upgrade replaces them. Keep `metadata.wringer-template`
as the template has it. `lint` compares that value with the hash of the template that the installed
`@wringer/gunshi` ships. The `maintain` topic's upgrade copies in the new value.

## Create

Read how the app starts, what it prints when it is ready, and which state it keeps. Then follow the
`create` topic: you survey the running app, and it ends with a feature in the registry for each area
of behaviour, a map of each one in the `verify` skill, and `bun verify lint` passing. In a repo
whose feature files come from an older version of wringer, the same topic says how to rewrite them
as maps.

## Prove

The work is done only when each of these holds. The `prove` topic gives the commands. When one does
not hold, fix what that topic names, and start its steps again.

1. `bun verify doctor` passes on `local`.
2. You make a small change to the app, and a fresh subagent that loads only the new `verify` skill
   checks it: it finds the feature in the index, drives what the change touches, records a verdict
   with its claim, and names no gap in the skill or the map.
3. After an edit to a file of the repo, `bun verify doctor` warns with `stale-app`. On a read-only
   target, if the repo has one, try one write: the CLI refuses it with `read-only`.
4. `bun verify publish` has written the report into the description of the PR that adds the CLI.

## Maintain

Keep these in place, as the `maintain` topic shows:

- **A verdict in each PR that changes a feature.** The agent drives what the change touches, records
  what it checked with `bun verify done`, and publishes the report into the PR. A reviewer reads the
  agent's words and the evidence there. Nothing in CI fails a PR that has no verdict.
- **`lint` in CI.** It needs no running app. When it reports another template hash, upgrade the
  template as the `maintain` topic says.
- **A map fixed with its feature.** A PR that changes a feature's behaviour updates the feature's
  map, and a PR that finds a map wrong fixes it.

Don't add a scheduled job. An agent checks a feature each time a PR changes it.

**Reply:** the PR link, and for each prove step, the command and the output lines that show it held.
