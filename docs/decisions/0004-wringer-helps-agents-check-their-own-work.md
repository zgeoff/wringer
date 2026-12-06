# 0004: wringer helps agents check their own work

- Date: 2026-12-06
- Status: decided

This record uses the words the [terms](../reference/terms.md) page defines: command, feature,
journey, run, verdict, evidence, report and gate.

## Decision

The owner chose this trust model. An agent that uses wringer is checking its own work, and it
doesn't lie on purpose. wringer helps it drive the app and shows a reviewer what it saw. wringer
never polices the agent.

- A verdict is the agent's claim that it checked a feature, with the evidence it gathered and the
  commit it checked. The report puts that in front of a reviewer, who samples pull requests and
  judges how far to trust each one.
- A command refuses only what it can't do, such as driving an app that isn't running. When a
  command notices anything else, such as an app that runs code from before the agent's last edit, it
  runs and adds a warning to its answer.
- A check that must be exact and repeatable belongs in the repo's own tests, such as an e2e test.
  wringer runs no check on the agent's behalf to prove it did the work.
- Each command adds no more than a trivial local check to its real work, measured in tens of
  milliseconds. A network call or a walk over the repo never runs on a command's path.
- Launch targets and attach targets get the same treatment.
- A feature file describes the feature's behaviour and how to drive it. An agent reads it and
  drives what its change touches. A full run-through of every feature, as a QA pass, is a separate
  use of the same files.

## Why

- Each guard was added to stop an agent faking a verdict, which agents don't do. Together the guards
  made every command cost about 2.3 s on a build machine, forced restarts after every edit, and made
  verification about a fifth of each agent build's time.
- The gate asked for a verdict on every feature that a change's paths reached, so a one-line wiring
  edit sent an agent through journeys of features it never changed.
- Scripted journeys turned feature files into weaker e2e tests. A test proves the behaviour better,
  and a description lets the agent check the part its change touches.
- A reviewer learns more about a change from the agent's evidence than from a passing gate.

## Rejected alternatives

| Option | Why not |
| --- | --- |
| Enforce verdicts with refusals and a CI gate | Its cost falls on every command and every build, and it guards against a threat that doesn't exist |
| Run every feature's journey as a script for each change | It makes the tool a slow e2e runner, and stops the agent choosing what its change needs checked |

## Consequences

- The gate goes. [0003](./0003-the-gate-passes-a-stale-verdict.md) stops applying once it does.
- A per-feature fingerprint, as in [0001](./0001-fingerprint-each-feature-separately.md), stays only
  as information for the report, such as marking a verdict older than the feature's last change.
- A journey becomes optional. A feature file keeps its commands in blocks that `lint` checks against
  the registry, so they stay valid.
- A change that adds a refusal, or a cost on a command's path, needs a new decision record.
