# Verification records

Wringer logs command outcomes that dispatch can tie to a run. When `done` succeeds, wringer saves the agent's claim about one feature as a verdict linked to a span of lines in that log. Review those lines alongside the worktree and deployment observations that `done` saved with the verdict to judge what the commands show.

```mermaid
flowchart LR
    C[Command outcome] --> E[Envelope]
    E -->|when tied to a run| L[Run log]
    L -->|read a span| D[done]
    G[Worktree] --> D
    A[Deployment] -->|when configured| D
    D -->|done envelope| L
    L --> R[Report]
```

A run is one session on one target. An envelope is the structured answer to a command. The agent checks named parts of the app, called features, and can give each feature its own verdict.

See [Run ownership](./run-ownership.md) for how a command starts, stops or recovers a run, and [Publishing](./publishing.md) for how the report and its evidence reach a pull request.

## Command envelopes

Keep a drive command's answer with the run and feature the command started with, so a concurrent `use` cannot move its evidence. Lifecycle commands can bind their answers to the run they act on, so `down` can log its result after clearing the current run. Other answers generally reflect the context in effect when the command finishes. If dispatch cannot associate an answer with a run, it returns the answer without appending an envelope to a run log.

Use the log's `drive` marker to identify commands that can count toward a verdict. Dispatch sets the marker after admission, so a reviewer can see what the agent tried even if the command fails. Set the marker based on the command's role, regardless of success or the presence of evidence. A command such as `guide` can count without calling the app.

Dispatch scrubs the payload before measuring it and the envelope before appending it. When dispatch caps oversized data, it puts the data in an evidence file and leaves a reference in the envelope. For `report --human`, dispatch keeps the full data in the answer and omits it from the log. If the append fails, dispatch returns the write failure in place of the command result, even if the command already took effect.

Preserve physical line numbers. Count a record once its newline has been written. Hold the run lock when appending and remove any unfinished tail before adding a record. When reading a current log, fail the read if a complete line is malformed. In recognized older logs, readers can skip records they cannot parse and keep the original line numbers of the records they can read.

## Verdict coverage

To use `done`, the agent needs a run that is still running and that this version of wringer can use. The agent also needs a registered feature and at least one valid claim in `--checked` or `--not-reached`. If the agent names no feature, `done` uses the current one. The agent supplies the judgment. If no doctor result is on record, the latest recorded result failed, or the span contains no covered commands, `done` stores warnings with the verdict.

`done` starts the span after the last readable verdict for that feature in the same run. For the first verdict, `done` starts at line one. The span ends at the last record `done` read, so a command that appends during `done` can fall outside the span even if its envelope precedes the verdict. Count a drive tagged with the verdict's feature. A drive with no feature can count for more than one verdict. Use the same rule to select covered commands from the span for the report.

Read a verdict from a successful `done` envelope with valid verdict data. Use the same reader to find a prior verdict and to build the report, following references to oversized payloads in both cases. Skip verdicts whose payload the reader cannot read or decode, or whose data has an unsupported shape, when setting a span boundary or listing verdicts in the report.

## Worktree and deployment revisions

Dispatch tries to label the envelope with a short `HEAD`. `done` requires the full worktree commit and records the branch and whether Git reports changes outside wringer's state. Keep this observation separate from the covered commands. Pick the span by log position and feature. The span can include commands from before a worktree edit or commit.

When `up` starts a launch run, it records the launch worktree's Git tree before the app starts, including uncommitted content Git would stage and excluding wringer state and the configured verify skill. `done` compares that baseline to the current tree, so edits present at launch can appear as uncommitted without producing `stale-app`. Leave the tree comparison out of ordinary drive commands. If wringer cannot read the tree, `done` fails.

For an attach target with `revision` configured, `attach` records the deployed commit it can resolve when it starts a run. `done` reads the revision again through read-only driver clients and tries to resolve it to a full commit in the local clone. Require the revision to identify a commit directly. A tag object that peels to a commit fails that check. `done` warns with `revision-differs` if the read or resolution fails, if the attach baseline is missing or different, or if the deployment differs from `HEAD`. If `done` has no successful revision observation, it leaves the verdict's deployed revision empty. The reviewer cannot tell from the verdict which revision served the commands between those reads.

## Verdicts in the report

For each feature, select the latest readable verdict by timestamp from the worktree's run logs for the current branch. On a detached `HEAD`, select from verdicts recorded on a detached `HEAD`. If Git confirms ancestry, count commits from the saved commit to the current `HEAD`. If either Git check fails, mark the verdict as rebased. Keep the selected verdict visible when its commit stops matching the head of the same branch, so the reviewer can see what the agent checked and decide whether it applies.
