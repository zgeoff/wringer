# Verification records

Wringer logs command outcomes that dispatch can tie to a run. When `done` succeeds, wringer saves the agent's claim about one feature as a verdict linked to that log. The verdict ties a span of log lines to the worktree and deployment observations from `done`. Those observations give the agent's claim context and let a reviewer judge what the commands show.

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

A run is one session on one target. An envelope is the structured answer to a command. A feature is a named part of the app that the agent checks and can give its own verdict.

[Run ownership](./run-ownership.md) explains how a command starts, stops or recovers a run. [Publishing](./publishing.md) explains how the report and its evidence reach a pull request.

## Command envelopes

Keep a command that drives under the run and feature it started with, so a concurrent `use` cannot move its evidence. Lifecycle commands can bind their answers to the run they act on, so `down` can log its result after clearing the current run. Other answers generally describe the context the command leaves behind. If dispatch cannot associate an answer with a run, it returns the answer without appending an envelope to a run log.

The log's `drive` marker identifies commands that can count toward a verdict. Dispatch sets it after admission, so an admitted command that fails can still show what the agent tried. Keep this marker independent of success or the presence of evidence. It classifies commands by their role, so even `guide` can count without a call to the app.

Dispatch scrubs the payload before measuring it and the envelope before appending it. When dispatch caps oversized data, it puts the data in an evidence file and leaves a reference in the envelope. The whole-data path for `report --human` keeps the data in the answer and leaves it out of the log. If the append fails, dispatch returns the write failure in place of the command result, even if the command already took effect.

Preserve physical line numbers. Log readers count a record once its newline lands, and writers serialize appends under the run lock and remove an unfinished tail before adding a record. A malformed complete line in a current log fails the read. Readers of recognized older logs can skip records they cannot parse while retaining the original line numbers of the records they can read.

## Verdict coverage

`done` requires a running run that this version can use, a registered feature, and at least one valid claim in `--checked` or `--not-reached`. It uses the current feature when the agent names none. The agent supplies the judgment, so `done` stores warnings with the verdict if the latest recorded doctor result is missing or failed, or if the span yields no covered commands.

`done` starts the span after the last readable verdict for that feature in the same run. For the first verdict, it starts at line one. The span ends at the last record `done` read, so a command that appends during `done` can land outside the span even if its envelope lands before the verdict. A drive tagged with the verdict's feature counts, and a drive with no feature can count for more than one verdict. Use that same rule to select covered commands from the span for the report.

A verdict becomes readable through a successful `done` envelope with valid verdict data. The same reader follows a reference to an oversized payload when it looks for a prior verdict or builds the report. A payload that cannot be read or decoded, or verdict data of an unsupported shape, contributes neither a boundary nor a report entry.

## Worktree and deployment revisions

Dispatch reads a short `HEAD` as a best-effort label for the envelope. `done` requires the full worktree commit and records the branch and whether Git reports changes outside wringer's state. Keep this observation separate from the covered commands. The span is picked by log position and feature, so it can include commands from before a worktree edit or commit.

When `up` starts a launch run, it records the launch worktree's Git tree before the app starts, including uncommitted content Git would stage and excluding wringer state and the configured verify skill. `done` compares that baseline to the current tree, so edits that were present at launch can appear as uncommitted without producing `stale-app`. Keep the tree comparison off ordinary drive commands. If wringer cannot read the tree, `done` fails.

For an attach target with `revision` configured, `attach` records the deployed commit it can resolve when it starts a run. `done` reads the revision again through read-only driver clients and tries to resolve it to a full commit in the local clone. The revision must identify a commit directly, so a tag object that peels to a commit is insufficient. `done` warns with `revision-differs` if the read or resolution fails, if the attach baseline is missing or different, or if the deployment differs from `HEAD`. An absent or failed observation at `done` leaves the verdict's deployed revision empty. The verdict makes no assertion about which revision served the commands between those reads.

## Verdicts in the report

The report takes the latest readable verdict by timestamp per feature across the worktree's run logs for the current branch. On a detached `HEAD`, it selects from verdicts recorded on a detached `HEAD`. The report counts commits from the saved commit to current `HEAD` if Git confirms ancestry, and marks the verdict as rebased if either Git check fails. Keep the selected verdict visible when its commit stops matching the head of the same branch, so the reviewer can see what the agent checked and decide whether it applies.
