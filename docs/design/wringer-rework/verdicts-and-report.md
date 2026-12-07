# Verdicts and the report

- **Decision records:** [0004](../../decisions/0004-wringer-helps-agents-check-their-own-work.md)

A verdict is the agent's claim that it checked a feature: what it checked and what it couldn't
reach, in its own words, with the commands it ran and their evidence underneath. `done` records the
claim, and the report puts it in front of a reviewer. A command refuses only what it can't do, and
warns about everything else. The gate, the fingerprints, the paths a feature lists, the journey
runner and `judge` are removed.

## Shape

```mermaid
flowchart LR
  agent -->|"drives"| commands
  commands -->|"envelopes, evidence"| log[run log]
  agent -->|"done --checked …"| done
  log --> done
  done -->|"verdict"| log
  log --> report
  report -->|"publish"| pr[PR description]
```

## Contracts

The agent records a verdict for the current feature, or for the one it names:

```bash
bun verify done --feature place-order \
  --checked 'Placed an order from the page. The heading showed the new ID, and the count rose by one.' \
  --not-reached 'The failure banner: nothing on this target makes an order fail.'
# → { ok: true, data: { verdict: { feature: 'place-order', commit: '3f2a91c…', … } },
#     warnings: [] } // or, say, [{ code: 'stale-app', message: '…', hint: '…' }]
```

```ts
// core, verdict. `done` takes `feature`, `checked` and `notReached`, and nothing else.
const doneArgsSchema = z
  .strictObject({
    feature: nameSchema.optional(), // defaults to the feature that `use --feature` set
    checked: z.string().min(1).max(1000).optional(), // what the agent drove and saw
    notReached: z.string().min(1).max(1000).optional(), // what it couldn't reach, and why
  })
  .refine((args) => args.checked !== undefined || args.notReached !== undefined);

const verdictSchema = z.strictObject({
  feature: nameSchema,
  checked: z.string().nullable(), // the agent's words, with secrets scrubbed
  notReached: z.string().nullable(),
  commit: z.string(), // HEAD when `done` ran
  dirty: z.boolean(), // the worktree held uncommitted changes when `done` ran
  branch: z.string().nullable(), // the branch when `done` ran; null on a detached HEAD
  deployedRevision: z.string().nullable(), // what an attach target's existing `revision` option read; null without one
  run: z.string(),
  at: z.iso.datetime(),
  target: z.strictObject({ name: nameSchema, evidence: z.enum(['upload', 'local']) }),
  evidence: z.array(evidenceSchema.extend({ url: z.string().optional() })), // as today
  warnings: z.array(warningSchema), // the warnings `done` gave
});
```

```ts
// core, envelope. Every command may warn. A warning never changes `ok` or the exit code.
const warningSchema = z.strictObject({
  code: z.enum(['no-doctor', 'doctor-failed', 'stale-app', 'revision-differs', 'nothing-driven']),
  message: z.string(),
  hint: z.string(), // the command that puts it right
});
// envelopeSchema, version 2: …existing fields
//   warnings: z.array(warningSchema), // empty when there are none
```

```ts
// core, run events. `up` records the tree the app started from, once.
// { type: 'run-started', …existing fields, tree: string } // a git tree ID of the worktree
```

`report` returns the verdicts of the current branch:

```ts
// core, verdict. Replaces today's report schema, with its statuses and unmapped paths.
const reportSchema = z.strictObject({
  branch: z.string().nullable(),
  head: z.string(),
  verdicts: z.array(
    z.strictObject({
      verdict: verdictSchema,
      behind: z.number().int().nullable(), // commits from the verdict's commit to the head
      rebased: z.boolean(), // the verdict's commit is no ancestor of the head; `behind` is null
    }),
  ),
});
```

`report --human` prints the same verdicts as markdown, and `publish` writes that markdown between
the report markers in the PR description:

```markdown
<details>
<summary>✅ <code>place-order</code> · checked at <code>3f2a91c</code>, 2 commits before the head · 4 commands · 530 ms · local</summary>

> **Checked.** Placed an order from the page. The heading showed the new ID, and the count rose by
> one.
>
> **Not reached.** The failure banner: nothing on this target makes an order fail.

<table>
<tr><th>#</th><th>Command</th><th>Result</th><th>Evidence</th></tr>
<tr><td>1</td><td><code>browser goto /</code></td><td>ok, 120 ms</td><td></td></tr>
<tr><td>2</td><td><code>browser snapshot --until-text placed</code></td><td>ok, 310 ms</td><td><img src="https://files.example/a1.png" width="320" /></td></tr>
</table>

</details>

<details>
<summary>⚠️ <code>order-log</code> · checked at <code>3f2a91c</code>, with uncommitted changes · nothing driven · local</summary>

> **Not reached.** The log line: the stream driver wasn't recording.

**Warning:** no command drove the app before `done`. Drive the feature, then run `done` again.

</details>
```

## Constraints

- `done` refuses only when no run exists, when the feature is unknown, or when both `checked` and
  `notReached` are missing. In every other state it records the verdict.
- A verdict covers the commands that ran in this run while its feature was current, or while no
  feature was, since the run started or since the feature's last `done`. Its evidence and its
  command table come from those commands. A failed command is among them, and the table shows it as
  failed.
- `done` warns with `nothing-driven` when none of those commands is a driver command, a repo
  command, `guide`, `lint` or `features`.
- `done` warns with `no-doctor` or `doctor-failed` for the doctor's state. The verdict stores each
  warning `done` gave.
- A command that needs a run still refuses with `not-running` when none exists. A command on a
  read-only target still refuses a write with `read-only`.
- A command that needs the doctor no longer refuses. It runs, and warns with `no-doctor` or
  `doctor-failed`.
- A command that drives the app never reads the worktree or git's index. It reads the HEAD commit
  for its envelope, as today. `up`, `doctor`, `done`, `report` and `publish` read more of git.
- On a launch target, `doctor` and `done` compare the worktree's tree with the run's `tree`, and
  warn with `stale-app` when they differ. The hint names `up --restart`.
- On an attach target that declares a revision, `doctor` and `done` warn with `revision-differs`
  when the deployed revision isn't the worktree's HEAD. Nothing compares files.
- The tree check reads the worktree's tree through a copy of the repo's own index, never through a
  fresh one, so that git hashes only the files that changed.
- `checked` and `notReached` pass through the same scrub as text evidence before they are stored.
- The report shows, for each feature, the latest verdict whose `branch` is the current branch. It
  lists nothing for a feature with no verdict.
- The report holds one folded block for each verdict, as today's report holds one for each feature.
  The block's summary line gives the sign, the feature, the commit and how far it is behind the
  head, the count and time of its commands, and the target.
- Inside the block, the agent's words come first in a quote block, word for word, then each warning,
  then the table of commands and their evidence. Everything outside the quote block is wringer's.
- A verdict shows a tick when `checked` is set and the verdict has no warning, and a warning sign
  otherwise. The sign ignores `dirty` and how far the commit is behind, because the summary line
  gives both in words.
- The report says how far the verdict's commit is behind the head. When the commit is no ancestor of
  the head, it says "before a rebase". When `dirty` is true, it says "with uncommitted changes".
- The claim and the warnings are never cut to fit GitHub's size limit. The size planner cuts the
  command table first, as today.
- `publish` refuses with `check-failed` when the branch has no verdict, and when no PR is open, as
  today.
- The `doctor-required` error code is removed. A verdict or a run log of the old shape is skipped
  when read, with no migration.
- The report block holds no data comment. `publish` removes one that an older version wrote.
- The registry builder throws at `build()` on each removed call or field, and the message names
  `guide create`.
- These are removed, with their tests, docs and error codes:

  | Removed                                                                                 | What goes with it                                                                                                                           |
  | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
  | `gate`, and the CI script that runs it                                                  | the `.gate()` policy, the data comment, the gate's failure texts                                                                            |
  | Fingerprints and change facts                                                           | patch IDs, the merge-base reads, the per-command tree probe, the report statuses `verified`, `stale`, `missing`, `unchanged` and `unpinned` |
  | A feature's `entries`, `extra`, `paths` and `commands`, and `.shared()` and `.ignore()` | the import walk, the `paths` and `unclaimed` lint checks, "changed paths no feature maps"                                                   |
  | Pins                                                                                    | `deployed`, `unpinned` and `local` pins, and the refusal when a deployed commit differs                                                     |
  | `journey run`                                                                           | the script builder, the journey result, the `journey` lint check, the journey refusals in `done`                                            |
  | `judge`                                                                                 | its command, and the judge items in a journey result                                                                                        |

- `bun verify lint` runs with the scripts that CI runs on each pull request. The verify workflow and
  the gate's script are deleted, as the [index](./README.md) says.
- Decision records 0001, 0002 and 0003 are marked superseded by 0004.

## Decisions

- **A verdict is the agent's claim, in free text, above the evidence.** A reviewer reads what the
  agent meant to check before the commands it ran.
  [0004](../../decisions/0004-wringer-helps-agents-check-their-own-work.md)
- **A verdict records the commit it was checked at, and nothing is fingerprinted.** The report shows
  that commit against the head.
- **The gate goes, and the report stays.**
- **Every guard that isn't "this can't be done" is a warning.**

## Designer's calls and assumptions

- **`journey run` and `judge` are removed.** A map has no steps to run, and the claim says what
  `judge` said. Keeping the runner would keep a second kind of feature file alive. The option turned
  down is a runner that a repo can still call on files of the old shape.
- **`done` records a verdict even when nothing was driven, with a warning.** The reviewer sees the
  warning beside the claim. The option turned down is today's refusal.
- **The stale-app check runs in `doctor` and `done`, never on a drive command.** Reading the tree
  walks the repo's index, which 0004 keeps off a command's path. The option turned down is a warning
  on every command.
- **The report picks verdicts by branch name.** A commit's ancestry breaks at a rebase, and a branch
  name survives it. The option turned down is picking verdicts whose commit is an ancestor of the
  head.
- **A verdict may hold only `notReached`.** An agent that couldn't check a feature says so in the
  report, where today it can only say so in its reply.
- **Assumes a copy of the repo's index gives the worktree's tree in tens of milliseconds.** One
  measurement on a 13,000-file repo gave 34 ms against 480 ms for a fresh index. The builder
  measures it, as the [index](./README.md) says, and gives the figure in the pull request. When the
  check costs more than 500 ms, the builder stops and brings the figure to the owner.

## Accepted risks

- **A branch name used a second time also shows the verdicts of its first use.** It reaches a
  reviewer, who sees a verdict marked "before a rebase" on a commit the pull request never held. The
  agent records the verdict again.
- **An agent drives an app that runs code from before its last edit.** It reaches the agent, which
  sees `stale-app` at `doctor` or `done`, and a reviewer, who sees the warning in the report. The
  agent restarts the app and checks again.
- **A verdict claims more than the agent checked.** It reaches a reviewer, who reads the command
  table under the claim and sees what ran. The reviewer asks for the check, or a test.
- **A feature that a change broke has no verdict, and nothing fails.** It reaches a reviewer, who
  sees which features the report lists, or that the pull request has no report at all, and users
  when no test covers the behaviour. A test for that behaviour puts it right.

## Builder decides

- The flag names of `done`, and the wording of each warning.
- The report's wording, and how its markdown and HTML fit GitHub's renderer.
- Whether `dirty` comes from the tree check or from its own git read.
- Whether the release lands as one pull request or several, and in what order.

## Out of scope

- Commands served by the supervisor. The [index](./README.md) says when that design follows.
- A reset command that returns a launched app's data to a known state.
- Which features a change should check. The agent decides, from the
  [feature maps](./feature-maps.md).
