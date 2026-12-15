# 0004: wringer helps agents check their own work

- Date: 2026-12-06
- Updated: 2026-12-07
- Decided by: the owner
- Status: decided

## Decision

Trust agents to check their own work. Agents use feature maps to choose what to check and how.
wringer never determines which features a change affects.

For each feature they check, agents write a verdict in their own words. They record what they
checked, what they couldn't reach, their evidence and the commit they checked. In the report,
reviewers can compare that commit with the branch tip. Reviewers sample pull requests and judge the
verdicts and evidence. CI has no verdict gate.

wringer refuses commands only when it cannot do the requested work. For other problems, such as
stale app code, it warns and runs the command. wringer follows these rules whether it launches the
app or attaches to it.

Limit wringer's overhead on commands that drive the app to tens of milliseconds, without network
calls or repository scans. Commands that agents run once or twice per verification can cost more.
Run checks that must be exact and repeatable in repository tests outside wringer.

## Why

- With the guards, commands that drove a launched app took about 2.3 s each on a build machine, and
  verification took about a fifth of each agent build (measured 2026-12). Agents had to restart the
  app after every edit.
- Reviewers learn more from a claim and its evidence than from a passing gate.
- Tests prove behavior better than scripted journeys. Agents use maps to check the affected behavior
  by more than one path.

## Rejected alternatives

| Option                                          | Why not                                                                                                                                                   |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Enforce verdicts through refusals and a CI gate | Guards aimed to stop fabricated verdicts. The owner saw no such threat. Path-based gates sent agents through unrelated features after small wiring edits. |
| Run every scripted journey for each change      | Agents lose control over what they check and use wringer as a slow end-to-end test runner.                                                                |
| Keep an optional script beside each map         | Agents would repeat map commands and be more likely to put tests back in feature files.                                                                   |
| Keep feature paths as hints                     | Agents must maintain paths. Wrong paths send agents to the wrong features. Trust in agents cannot rest on a setting they routinely got wrong (2026-12).   |
