# 0001: Compare checked commits with the branch tip

- Date: 2026-11-21
- Updated: 2026-12-06
- Decided by: the owner
- Status: decided

## Decision

Record the commit you checked in each feature verdict. In the report, show the checked commit
alongside the branch tip.

## Why

Reviewers use the commit and evidence to decide whether to ask for another check. See
[why wringer leaves verification to agents](./0004-wringer-helps-agents-check-their-own-work.md).

## Rejected alternatives

| Option                              | Why not                                                                                             |
| ----------------------------------- | --------------------------------------------------------------------------------------------------- |
| Fingerprint each feature separately | Agents must maintain path lists and may have to check unrelated features after a small wiring edit. |
| Fingerprint the whole diff          | Any edit makes every verdict stale.                                                                 |
