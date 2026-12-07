# 0003: The gate passes a stale verdict

- Date: 2026-12-03
- Status: superseded by [0004](./0004-wringer-helps-agents-check-their-own-work.md)

This record uses the words the [terms](../reference/terms.md) page defines: feature, journey,
verdict, fingerprint, report and gate.

## Decision

The owner chose this rule. A verdict whose fingerprint differs from the one `bun verify gate`
computes is stale, and `gate` passes it. `gate` fails a changed feature when it has no verdict. The
report shows a stale feature's journey, and marks the feature as verified at an earlier state, so a
reviewer sees which verdicts predate the last change to the feature's files.

When a registry sets `.gate({ unpinned: 'refuse' })`, `gate` still fails an unpinned verdict, stale
or not.

## Why

- The gate checks that the agent tested its change. It was never meant to make the agent test the
  change again after every edit.
- When `gate` failed a stale verdict, each fix after a journey and each rebase onto a newer base
  sent the agent back to run the journeys again. One agent build ran its journeys 5 times before the
  gate passed.
- The reviewer still sees the state of each verdict in the report, and decides whether an edit after
  the journey needs another run.

## Rejected alternatives

| Option                       | Why not                                                                       |
| ---------------------------- | ----------------------------------------------------------------------------- |
| `gate` fails a stale verdict | every edit after `done`, and every rebase, makes the agent run journeys again |
| drop the fingerprints        | the report could no longer show which verdicts predate the last change        |

## Consequences

- Each feature keeps its own fingerprint, as decided in
  [0001](./0001-fingerprint-each-feature-separately.md). The report uses it to mark a stale verdict.
- A PR can merge with a verdict on code older than its last commit. The report shows it, and the
  reviewer decides whether to ask for another run.
