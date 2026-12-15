# 0004: wringer helps agents check their own work

- Date: 2026-12-06
- Updated: 2026-12-07
- Status: decided

This record uses the words the [terms](../reference/terms.md) page defines: command, feature,
journey, run, verdict, evidence, report, gate and fingerprint.

## Decision

The owner chose this trust model. An agent that uses wringer is checking its own work, and it
doesn't lie on purpose. wringer helps it drive the app and shows a reviewer what it saw. wringer
never polices the agent.

- A verdict is the agent's claim that it checked a feature: what it checked and what it couldn't
  reach, in its own words, with the evidence it gathered and the commit it checked. The report puts
  that in front of a reviewer, who samples pull requests and judges how far to trust each one.
- A command refuses only what it can't do, such as driving an app that isn't running. When a command
  notices anything else, such as `done` finding that the app runs code from before the agent's last
  edit, it runs and adds a warning to its answer.
- A check that must be exact and repeatable belongs in the repo's own tests, such as an e2e test.
  wringer runs no check on the agent's behalf to prove it did the work.
- Each command that drives the app adds no more than a trivial local check to its real work,
  measured in tens of milliseconds. A network call or a walk over the repo never runs on its path. A
  command that an agent runs once or twice in a check, such as `doctor` or `done`, may cost more.
- Launch targets and attach targets get the same treatment.
- A feature file is a map: it describes the feature's behaviour and how to drive it. An agent reads
  it, decides what its change touches, and drives that. wringer never works out which features a
  change reaches.

## Why

- Each guard was added to stop an agent faking a verdict, which agents don't do. Together the guards
  made every command that drives a launched app cost about 2.3 s on a build machine, forced restarts
  after every edit, and made verification about a fifth of each agent build's time.
- The gate asked for a verdict on every feature that a change's paths reached, so a one-line wiring
  edit sent an agent through journeys of features it never changed.
- Scripted journeys turned feature files into weaker e2e tests. A test proves the behaviour better,
  and a map lets the agent check the part its change touches, by more than one path.
- A reviewer learns more about a change from the agent's claim and its evidence than from a passing
  gate.
- A tool that exists to raise trust in agents can't rest on a setting that agents get wrong by
  default. The paths a feature lists were such a setting.

## Rejected alternatives

| Option                                                       | Why not                                                                                                              |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| Enforce verdicts with refusals and a CI gate                 | Its cost falls on every command and every build, and it guards against a threat that doesn't exist                   |
| Run every feature's journey as a script for each change      | It makes the tool a slow e2e runner, and stops the agent choosing what its change needs checked                      |
| Keep an optional scripted journey beside each map            | The script repeats the map's commands, and invites agents to write tests in feature files again                      |
| Keep each feature's paths as a hint of what a change reaches | A repo has to keep the paths right, which takes care that agents don't give it by default, and a wrong hint misleads |

## Consequences

- The gate goes. [0003](https://github.com/zgeoff/wringer/blob/761579de/docs/decisions/0003-the-gate-passes-a-stale-verdict.md) stops applying once it does.
- Fingerprints go, with the paths each feature lists. A verdict records the commit it was checked
  at, and the report shows that commit against the branch's head.
  [0001](https://github.com/zgeoff/wringer/blob/761579de/docs/decisions/0001-fingerprint-each-feature-separately.md) stops applying.
- Journeys go. A feature file keeps its commands in blocks that `lint` checks against the registry,
  so they stay valid. [0002](https://github.com/zgeoff/wringer/blob/761579de/docs/decisions/0002-a-journey-is-a-bash-script.md) stops applying.
- A change that adds a refusal, or a cost on a command's path, needs a new decision record.
