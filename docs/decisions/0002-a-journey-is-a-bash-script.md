# 0002: Use feature maps for verification

- Date: 2026-12-01
- Updated: 2026-12-06
- Decided by: the owner
- Status: decided

## Decision

Describe each feature's behavior and how to drive it in a feature map. Agents choose what to check.

## Why

Agents can take more than one path to check the behavior a change affects. They get stronger
evidence of behavior from repository tests than from scripted journeys. See
[why agents check their own work](./0004-wringer-helps-agents-check-their-own-work.md).

## Rejected alternatives

| Option                                      | Why not                                                             |
| ------------------------------------------- | ------------------------------------------------------------------- |
| Run each feature's journey as a Bash script | Agents would have to run slow tests without choosing what to check. |
