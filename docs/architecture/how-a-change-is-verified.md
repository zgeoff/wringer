# How a change is verified

Look up these words on the [terms](../reference/terms.md) page: registry, target, driver, command,
feature, map, run, doctor, verdict, warning, evidence and report.

Each repo builds its own verify CLI, run as `bun verify`, from the `@wringer/*` packages and a
registry of its own. A coding agent uses that CLI to drive the repo's real app, records a verdict
that says what it checked for each feature it changed, and publishes a report into the PR. A
reviewer reads the report there. wringer helps the agent check its own work: it warns when a result
may mean less than it looks, and nothing in CI reads a verdict.

```mermaid
flowchart LR
  agent[agent] -->|"bun verify up"| run[run on a target]
  run -->|"bun verify doctor"| ready[app ready]
  agent -->|"driver commands"| app[the app]
  agent -->|"bun verify done --checked"| verdict[verdict]
  verdict -->|"bun verify publish"| pr[PR description]
  reviewer[reviewer] -->|"reads"| pr
```

## The path of a change

1. The agent finds each feature its change touches in the index of the repo's verify skill, and
   reads the feature's map. wringer never works out which features a change reaches.
2. The agent starts a run on a target. On a launch target, `up` launches the app. On an attach
   target, `attach` reaches an app that already runs elsewhere.
3. The agent runs `doctor` to check that the app and each driver are ready.
4. The agent decides from the map what its change needs checked, and drives that with driver
   commands, such as a browser click or an http request. Each command writes its evidence.
5. The agent runs `done` with what it checked, which records the feature's verdict with the commit
   and the commands. [Verdicts and warnings](./verdicts.md) covers what a verdict holds and what
   `done` warns about.
6. The agent runs `publish`, which writes the report into the PR description. It also uploads the
   evidence to the repo's file host when the target sets `evidence: 'upload'`.
   [PR report](./pr-report.md) covers it.

## Processes

Each CLI command runs as its own short process. A run also has one supervisor process: `up` or
`attach` starts it, and `down` or `detach` stops it. A launch target is one that `up` starts, such
as the app on the agent's machine, and on it the supervisor owns the app and every driver's
background service, such as the browser. An attach target is one that `attach` reaches without
starting it, such as a deployed preview, and on it the supervisor owns only the driver services. The
supervisor writes the run's events to the run log.

## State

wringer keeps everything a run writes in the repo's `.wringer/` folder:

- the run log;
- the run's secrets file, which holds the secrets that the run's commands learned, so that each
  later command can scrub them;
- the evidence of each feature;
- a record of each evidence link `publish` uploaded, so a later `publish` reuses it.

wringer leaves `.wringer/` out of the tree it records when the app starts, so the evidence that a
run writes never raises a `stale-app` warning. Only the report in the PR description and the
evidence that `publish` uploads to a file host leave the machine.

## Secrets

wringer scrubs each secret it knows, from the registry, the environment and the secrets file, out of
all the text it writes. It also checks each file before the file leaves the machine.
[Redaction](./redaction.md) covers both.

## wringer on itself

wringer verifies its own changes with its own CLI and a registry of its own, against a small shop
app in `packages/shop-example/`. [Self-verify](./self-verify.md) covers that registry, the verify
skill an agent follows to check each feature, and what CI runs.
