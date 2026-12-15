# 0004: wringer helps agents check their own work

- Date: 2026-12-06
- Updated: 2026-12-07
- Decided by: the owner
- Status: decided

## Decision

Trust agents to check their own work. Agents use feature maps to choose what to check and how.
wringer never infers which features a change affects.

Agents write a [verdict](../architecture/verification-records.md#verdict-coverage) in their own
words for each feature they check. They record what they checked, what they couldn't reach, their
evidence and the commit. Reviewers sample pull requests and judge the verdicts and evidence. The
report compares the checked commit with the branch tip. CI has no verdict gate.

wringer refuses commands only when it cannot do the requested work. For other problems, such as
stale app code, it warns and runs the command. wringer follows these rules whether it launches the
app or attaches to it.

Limit wringer's overhead on commands that drive the app to tens of milliseconds, without network
calls or repository scans. Commands that agents run once or twice per verification can cost more.
Run checks that must be exact and repeatable in repository tests outside wringer. Write a new
decision record before adding a command refusal or increasing the cost of running a command.

## Why

- With the guards on, agents waited about 2.3 seconds for each command that drove a launched app on
  a build machine. They spent about a fifth of each build on verification and restarted the app
  after every edit (measured 2026-12).
- Reviewers learn more from a claim and its evidence than from a passing gate.
- Tests prove behavior better than scripted journeys. Agents use maps to check the affected behavior
  by more than one path.

## Rejected alternatives

| Option                                          | Why not                                                                                                                                                   |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Enforce verdicts through refusals and a CI gate | The guards targeted fabricated verdicts, a risk the owner did not see. A path-based gate sent agents through unrelated features after small wiring edits. |
| Run every scripted journey for each change      | Agents lose control over what they check and use wringer as a slow end-to-end test runner.                                                                |
| Keep an optional script beside each map         | Agents would repeat commands from the maps and be more likely to put tests back in feature files.                                                         |
| Keep feature paths as hints                     | Agents would have to keep paths accurate or risk checking the wrong features.                                                                             |
