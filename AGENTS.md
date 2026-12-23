# Agent Guidelines

This repo is wringer, a verification framework that each repo wraps in its own CLI. It publishes the
`@wringer/*` packages to npm.

## Vision

Aim every design, build and review decision at these goals:

- wringer is an agent-friendly, unified CLI for structured verification, across different tools and
  targets.
- wringer helps an agent check its own work, and never polices the agent.
- A command that drives the app costs tens of milliseconds, not seconds.
- Anything that must be exact and repeatable is a test in the repo's own tests, and wringer never
  runs it.

## Required reading

The rules a task needs are not repeated here. Load the skill for the work before starting it. The
shared skills are in your agent's own install, and this repo keeps no copy of them. The one skill in
`.agents/skills/` is `verify`, and `.claude/skills` links to that folder. The shop example has a
skill of its own, `verify-shop`, in `packages/shop-example/verify-shop/`.

| Skill           | Load before                                                                        |
| --------------- | ---------------------------------------------------------------------------------- |
| `docs-writing`  | writing or editing any committed prose: READMEs, this file                         |
| `code-style`    | writing, reviewing, or renaming any TypeScript — the shared function-verb taxonomy |
| `testing`       | designing, writing, or reviewing tests                                             |
| `skill-writing` | writing or editing a skill                                                         |
| `cold-read`     | checking a skill you wrote or changed, before its PR                               |
| `deslop`        | editing the prose of a skill you wrote or changed, before its PR                   |
| `ci-design`     | adding, changing, or reviewing a workflow, a job, or a trigger                     |

To check a change to a package, load the [`verify` skill](.agents/skills/verify/SKILL.md), read the
map of each feature the change touches, and drive it with `bun verify`. The `verify` skill belongs
to this repo, so edit it here.

When you write or edit a skill, including a file in its `references/`, such as a feature file of the
`verify` skill or of the `verify-shop` skill in `packages/shop-example/verify-shop/`:

1. Load the `skill-writing`, `cold-read` and `deslop` skills from your agent's own install.
2. Do every step in the "Check it" section of the `skill-writing` skill. In its last step, you fill
   in the `## Checks` section of the PR template. The filled section is your proof. Hand it back
   with everything else that skill's `**Reply:**` line lists.

## Operations

- Every change reaches `main` through a pull request, and the pull request merges only once CI
  passes. Work on a branch, push the branch, and open a pull request with the repo's template.
- Use [Conventional Commits](https://www.conventionalcommits.org/) for all commit messages, with a
  lowercase header of at most 72 characters.
- Commit subjects use the imperative mood ("add X", never "added X" or a bare noun phrase).
- Commit messages carry no attribution lines: no co-author trailers and no generator notes.

## Repo structure

wringer is one Bun workspace. See the README's [Layout](README.md#layout) for each top-level
folder's role.

repo-sync delivers the skill-gate hook, the PR template and the pull-request workflow from
zgeoff/tools, and overwrites a local edit. `review.json` lists those paths. Change one of them in
zgeoff/tools. To see whether repo-sync owns a file, run `git log` on it: the sync bot makes every
commit to a synced file. The pre-push baseline comes from `@zgeoff/chex`, and `@zgeoff/diet` caps
each hook job's memory.

## Packages

- Each package takes the name `@wringer/<folder>`. Its `exports` map points `types` at the emitted
  `dist/index.d.ts` and `default` at `src/index.ts`, so Bun runs the source.
- Every external version lives once, in the root `workspaces.catalog`. A package writes `"catalog:"`
  for an external dependency and `"workspace:*"` for an internal one.
- The root `package.json` declares only tooling.
- Pin exact versions, with no `^` or `~` ranges. The one exception is a peer dependency, which takes
  a range whose floor is the oldest release with every API the source uses, such as `zod` at
  `^4.0.0`. An exact peer pin would force every consumer onto one version. Each package also lists
  its peer in `devDependencies` through `catalog:`.

## Public repo

The repo is public, and everything pushed to it stays public. Keep your own environment out of it.

- Leave out home directory paths, host names, private network names, cloud details, and the names of
  the tools and agents you work with.
- Leave out any one user's name, rules, repos and evidence.

Before you commit, grep the diff for `sk-ant`, `GOCSPX`, `AGE-SECRET-KEY`, `ops_`, `/home/` and
`.ts.net`.

## Toolchain

- Bun is pinned in `.bun-version`. `bun run format` fixes formatting.
- [`@zgeoff/rig`](https://www.npmjs.com/package/@zgeoff/rig) runs the tests, with each lane as
  `rig.config.ts` resolves it. `bun run test` runs the unit lane in parallel workers,
  `bun run test:browser` the `*.browser.test.ts` files and `bun run test:docker` the
  `*.docker.test.ts` files. Rig finds a file you name only once git tracks it, so `git add` a new
  test file first.
- Rerun the test files you're working on by naming them, as in `bun run test <file>`.
- Don't run `bun run test:related` by hand before a push, because the pre-push hook runs the related
  tests of the files you push.
- Leave folders, lanes and whole suites to CI, because on a small host they are slow and can time
  out tests your change didn't break. That includes `bun run check`, which runs the audit, the
  static checks, the unit tests and the browser and Docker tests. Outside CI, rig refuses a folder,
  a lane or a whole suite unless `RIG_ALLOW_WIDE_RUN=1` is set.
- Before a push, you may run `bun run lint` and `bun run typecheck` over the whole repo.
- Leave `bun run lint:full`, the type-aware lint, to CI. It can run out of memory on a small host.
- CI runs the shared checks on each pull request, then each script that `.github/ci.yml` lists:
  `deadcode format:check lint:full typecheck verify:lint test`. The `main` workflow runs
  `test:browser`, `test:docker` and `test:windows` on each merge. When you change either list,
  change `bun run check` in the same commit, except for `test:windows`, which runs only on Windows.
- `bun run typecheck` runs `tsrs --fast` twice: over `tsconfig.json`, then over `tsconfig.web.json`
  for `packages/shop-example`, which holds browser code. In one pass, a global that one package
  declares reaches every package. `lint:full` checks each file under the nearest `tsconfig.json`, so
  it catches a use of another package's global. A package's `build` script emits its declarations
  with `tsrs`.
- `lint:full` adds the type-aware rules and a type check, and fails on an unused disable directive.
  It runs with `TSRS_FAST=1`, and oxlint runs the type-aware rules through `tsrs-lint`, which `tsrs`
  ships. It runs in CI, never in a git hook.
- release-please and the `main` workflow release and publish each package, once every test job of
  the run passed or was skipped.
- lefthook runs oxlint, oxfmt, format-codemod and gitleaks before a commit, and commitlint on the
  message. Before a push it runs the shared pre-push baseline: the format check and typecheck over
  the whole tree, and lint and the tests over what the branch changes.
