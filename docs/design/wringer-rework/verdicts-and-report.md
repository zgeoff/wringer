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
  deployedRevision: z.string().nullable(), // the commit an attach target's `revision` option read at `done`; null without one
  covers: z.strictObject({ from: z.number().int(), to: z.number().int() }), // the first and last lines of the run log it covers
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
// core, run events. `up` records the tree the app started from, once. `attach` records the
// deployed commit, when the target declares a revision.
// { type: 'run-started', …existing fields, less `fingerprint`, tree?: string, revision?: string }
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

`report --human` prints the verdicts as markdown with local evidence, and `publish` writes the same
blocks, with links to the uploaded evidence, between the report markers in the PR description. A row
of the table names its command without arguments, because the run log holds no more:

```markdown
<details>
<summary>✅ <code>place-order</code> · checked at <code>3f2a91c</code>, 2 commits before the head · 4 commands · 530 ms · local</summary>

> **Checked.** Placed an order from the page. The heading showed the new ID, and the count rose by
> one.
>
> **Not reached.** The failure banner: nothing on this target makes an order fail.

<table>
<tr><th>#</th><th>Command</th><th>Result</th><th>Evidence</th></tr>
<tr><td>1</td><td><code>browser goto</code></td><td>ok, 120 ms</td><td></td></tr>
<tr><td>2</td><td><code>browser click</code></td><td>ok, 60 ms</td><td></td></tr>
<tr><td>3</td><td><code>browser screenshot</code></td><td>ok, 310 ms</td><td>page.png (48 kB)</td></tr>
<tr><td>4</td><td><code>orders count</code></td><td>ok, 40 ms</td><td></td></tr>
</table>

</details>

<details>
<summary>⚠️ <code>order-log</code> · checked at <code>3f2a91c</code>, with uncommitted changes · nothing driven · local</summary>

> **Not reached.** The log line: the stream driver wasn't recording.

**Warning:** no command drove the app before `done`. Drive the feature, then run `done` again.

</details>
```

## Constraints

- `done` refuses bad arguments with `usage`: an unknown feature, no feature named and none current,
  a text over its limit, or neither `checked` nor `notReached`. It refuses with `not-running` when
  the target has no running run. It fails with `environment` when a git read it needs fails, or when
  it can't write the run log. In every other state it records the verdict.
- A verdict covers the commands of this run whose feature is the verdict's, or that ran while no
  feature was current, since the run started or since the feature's last `done`. A failed command is
  among them. `covers` stores where that span starts and ends in the run log. `done`, `report` and
  the upload all read the commands through `covers`, so the table and the evidence always match what
  `done` counted.
- `done` warns with `nothing-driven` when none of those commands is a driver command, a repo
  command, `guide`, `lint` or `features`.
- `done` warns with `no-doctor` or `doctor-failed` for the doctor's state. The verdict stores each
  warning `done` gave.
- A command that needs a run still refuses with `not-running` when none is running. The rule for a
  read-only target stays as it is: a command that touches the target refuses a write, and `publish`
  writes only to the pull request and the file host.
- A command that needs the doctor no longer refuses. It runs, and warns with `no-doctor` or
  `doctor-failed`.
- `doctor` still fails with `check-failed` when one of its checks fails. `stale-app` and
  `revision-differs` are warnings on its answer, and never change whether the doctor passed.
- A command that drives the app never reads the worktree or git's index. It reads the HEAD commit
  for its envelope, as today. `up`, `doctor`, `done`, `report` and `publish` read more of git.
- On a launch target, `doctor` and `done` compare the worktree's tree with the run's `tree`, and
  warn with `stale-app` when they differ. The hint names `up --restart`.
- The tree is of the repo that holds the launch's working directory. It counts each tracked file and
  each untracked file that git doesn't ignore, leaves out the state folder, and treats submodules as
  today's snapshot does. The tree check reads it through a copy of the repo's own index, never
  through a fresh one, so that git hashes only the files that changed, and it writes nothing to the
  repo's index.
- On an attach target that declares a revision, `attach`, `doctor` and `done` each read it and
  resolve it to a commit, as `readDeployedCommit` does today. `attach` stores that commit as the
  run's `revision`. `doctor` and `done` warn with `revision-differs` when the commit they read isn't
  the worktree's HEAD, when it isn't the run's `revision`, or when the read fails. The second case
  means the deployment changed during the check, and the hint names `detach` and `attach`. Nothing
  compares files.
- `--human` and `--brief` output print each warning.
- `checked`, `notReached` and each warning's text pass through the same scrub as text evidence
  before they are stored or printed. `branch` is stored as git gives it.
- The report escapes the agent's words, so that a report marker or HTML in them shows as text and
  never breaks the block.
- The report shows, for each feature, the latest verdict whose `branch` is the current branch, or
  whose `branch` is null on a detached HEAD. It lists nothing for a feature with no verdict.
- The head, for `report` and for `publish`, is the worktree's HEAD. `publish --pr` writes the same
  report to the pull request it names.
- The report holds one folded block for each verdict, as today's report holds one for each verified
  or stale feature. The block's summary line gives the sign, the feature, the commit and how far it
  is behind the head, the count and time of its commands, and the target.
- Inside the block, the agent's words come first in a quote block, word for word, then each warning,
  then the table of commands and their evidence. Everything outside the quote block is wringer's.
- A verdict shows a tick when `checked` is set and the verdict has no warning, and a warning sign
  otherwise. The sign ignores `dirty` and how far the commit is behind, because the summary line
  gives both in words.
- The report says how far the verdict's commit is behind the head. When the commit is no ancestor of
  the head, it says "before a rebase". When `dirty` is true, it says "with uncommitted changes".
- The claim and the warnings are never cut to fit GitHub's size limit. The size planner cuts the
  command table first, and the report notes each cut, as today. When the claims and warnings alone
  pass the limit, `publish` fails, as it does today when nothing more can be cut.
- `publish` refuses with `check-failed` when the branch has no verdict. That refusal is new. With no
  open pull request it behaves as today.
- The `doctor-required` error code is removed. A verdict of the old shape is skipped when read, with
  no migration.
- While the current-run pointer names a run that an older version started, `down` and `detach` still
  stop it, and every other command that starts or needs a run, `up` and `attach` among them, refuses
  with `not-running` and a hint that names `down`.
- The report block holds no data comment. `publish` removes one that an older version wrote.
- The registry builder keeps each removed call as a stub that takes any arguments. `build()` throws
  when a stub was called or a feature holds a removed field. The message names `guide create`, and
  says that `wringer-gunshi guide create` prints it without a registry.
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

- **An agent drives one feature while another is current.** Its commands count towards the other
  feature. It reaches a reviewer, who sees a verdict whose command table is short or empty, with
  `nothing-driven` when nothing else ran. The agent runs `use --feature`, drives again and records
  the verdict again.
- **A branch name used a second time also shows the verdicts of its first use.** It needs a checkout
  that outlives both branches, because verdicts live in the repo's state folder. It reaches a
  reviewer, who sees a verdict whose commit isn't among the pull request's commits: the summary line
  gives its distance from the head, or "before a rebase" when the first use never merged. The agent
  records the verdict again.
- **An agent drives an app that runs code from before its last edit.** It reaches the agent, which
  sees `stale-app` at `doctor` or `done`, and a reviewer, who sees the warning in the report. The
  agent restarts the app and checks again.
- **A verdict claims more than the agent checked.** It reaches a reviewer, who reads the command
  table under the claim and sees what ran, or a note that the table was cut. The reviewer asks for
  the check, or a test.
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
