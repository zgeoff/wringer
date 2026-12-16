# 0004: wringer helps agents check their own work

- Date: 2026-12-06
- Updated: 2026-12-07
- Decided by: the owner
- Status: decided

## Decision

Trust agents to check their own work. Agents use feature maps to choose what to check and how.
wringer never infers which features a change affects.

Agents write a verdict in their own words for each feature they check. They record what they
checked, what they couldn't reach, evidence and the commit. Reviewers sample pull requests and judge
the verdicts and evidence. CI has no verdict gate.

wringer refuses commands only when it cannot do the requested work. For other problems, such as
stale app code, it warns and runs the command, on a launched or an attached app.

Keep wringer's overhead on commands that drive the app to tens of milliseconds, with no network
calls or repository scans. Commands that agents run once or twice per verification can cost more.
Run checks that must be exact and repeatable in repository tests outside wringer. Write a new
decision record before adding a refusal or command cost.

## Why

- With the guards on, each command that drove a launched app took about 2.3 seconds, verification
  took a fifth of each build, and agents restarted the app after every edit (measured 2026-12).
- Reviewers learn more from a claim and its evidence than from a passing gate.
- Tests prove behavior better than scripted journeys. Agents use maps to check the affected behavior
  by more than one path.

## Rejected alternatives

| Option                                          | Why not                                                                                                                                                   |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Enforce verdicts through refusals and a CI gate | The guards targeted fabricated verdicts, a risk the owner did not see. A path-based gate sent agents through unrelated features after small wiring edits. |
| Run every scripted journey for each change      | Agents lose control of what they check, and wringer becomes a slow end-to-end test runner.                                                                |
| Keep an optional script beside each map         | Scripts repeat the maps' commands and invite tests back into feature files.                                                                               |
| Keep feature paths as hints                     | Agents routinely got the paths wrong (checked 2026-12), and wrong paths send them to the wrong features.                                                  |
