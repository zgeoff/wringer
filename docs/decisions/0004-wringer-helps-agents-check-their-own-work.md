# 0004: wringer helps agents check their own work

- Date: 2026-12-06
- Updated: 2026-12-07
- Decided by: the owner
- Status: decided

## Decision

Trust agents to check their own work. Agents identify affected features and decide what to check.
They use feature maps to learn how features behave and how to drive them.

Agents write their verdicts in their own words. They record what they checked, what they couldn't
reach, the evidence and the commit they checked. Reviewers sample pull requests and judge the
verdicts and evidence in wringer's report. CI has no verdict gate.

wringer refuses a command only when it cannot do the requested work, such as driving an app that
isn't running. It warns about other problems, including stale app code, and runs the command.
wringer follows both rules whether it launches the app or attaches to it.

For commands that drive the app, wringer limits its overhead to a local check that costs tens of
milliseconds and uses neither network calls nor repository scans. Commands that agents run once or
twice per verification can cost more. Keep exact, repeatable checks in repository tests and run them
outside wringer.

## Why

- Enforcing verdicts slows commands and builds and forces agents to restart the app after each edit.
  The owner trusts agents to report honestly.
- Reviewers learn more from a claim and its evidence than from a passing gate.
- Tests prove behavior better than scripted journeys. Agents use maps to check the affected behavior
  by more than one path.

## Rejected alternatives

| Option                                          | Why not                                                                                                                                                 |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Enforce verdicts through refusals and a CI gate | Preventing false claims slows down every command and build. With a path-based gate, agents have to check unrelated features after small wiring changes. |
| Run every scripted journey for each change      | Agents lose control over what they check and use wringer as a slow end-to-end test runner.                                                              |
| Keep an optional script beside each map         | Agents would duplicate map commands in scripts and be more likely to put tests in wringer.                                                              |
| Keep feature paths as hints                     | Agents tend to leave paths inaccurate and are misled by the resulting hints.                                                                            |
