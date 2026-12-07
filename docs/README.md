# Documentation

## Architecture

- [How a change is verified](./architecture/how-a-change-is-verified.md): the path of a change, the
  processes, the state folder, and where each subsystem's doc is.
- [Verdicts and warnings](./architecture/verdicts.md): what a verdict records, what each warning
  means, and what a run records to raise one.
- [PR report](./architecture/pr-report.md): how `publish` writes the report into the PR description,
  fits it to GitHub's limit, and uploads its evidence.
- [Redaction](./architecture/redaction.md): how secrets stay out of everything a run publishes.
- [Self-verify](./architecture/self-verify.md): how wringer verifies its own changes.

## Decisions

- [0001: Fingerprint each feature separately](./decisions/0001-fingerprint-each-feature-separately.md):
  superseded by 0004.
- [0002: A journey is a bash script](./decisions/0002-a-journey-is-a-bash-script.md): superseded
  by 0004.
- [0003: The gate passes a stale verdict](./decisions/0003-the-gate-passes-a-stale-verdict.md):
  superseded by 0004.
- [0004: wringer helps agents check their own work](./decisions/0004-wringer-helps-agents-check-their-own-work.md):
  why a verdict is the agent's claim, a guard is a warning, and the gate, fingerprints and journeys
  go.

## Design

- [wringer rework](./design/wringer-rework/README.md): the design of the rework. The parts that make
  a verdict the agent's claim, remove the gate and make a feature file a map are built. The
  measurement of a command's overhead is not.

## Runbooks and reference

- [Releasing](./runbooks/releasing.md): the one-time release setup, the first publish of a new
  package, merging a release pull request, and the recoveries a failed release needs.
- [Check flags](./reference/check-flags.md): `--get`, `--expect-data`, the waits that fail a
  command, and `browser reset`.
- [The verify CLI](./reference/verify-cli.md): the guide, what `lint` checks in the skill and its
  feature maps, and how the CLI reads flags and prints.
- [Drivers](./reference/browser-driver.md): the [browser](./reference/browser-driver.md),
  [db](./reference/db-driver.md), [http](./reference/http-driver.md),
  [MCP](./reference/mcp-driver.md), [stream](./reference/stream-driver.md) and
  [terminal](./reference/terminal-driver.md) drivers' commands and limits.
- [The core package](./reference/core.md): the envelope, the default effect, secrets, globs, run
  state and hosts.
- [Error codes](./reference/error-codes.md): each error code, its exit code and what it means.
- [Terms](./reference/terms.md): what registry, target, driver, action, command, feature, map, run,
  doctor, verdict, warning, evidence and report mean.
- [Browser locators](./reference/browser-locators.md): the flags that pick one element for a
  `@wringer/browser` command.
- [Declared secret source](./reference/declared-secret-source.md): where `runVerify` reads the
  values of the registry's declared secrets.
- [HTTP endpoints](./reference/http-endpoints.md): the named endpoints of an `@wringer/http` target,
  and requests sent without the session.
