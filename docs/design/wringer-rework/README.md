# wringer rework

- **Decision records:** [0004](../../decisions/0004-wringer-helps-agents-check-their-own-work.md)

An agent uses wringer to drive an app and check its own change. Today each feature file is a bash
script, and each command that drives a launched app and needs the doctor first checks that the agent
may run it, which costs about 2.3 s on a 2-vCPU machine. A CI check, the gate, then asks for a
verdict on every feature whose files a change touches. This design makes a feature file a map that
the agent reads and drives from, and makes a verdict the agent's own claim with the evidence under
it. It removes the gate, and the fingerprints, path lists and journey runner that exist to feed it.

## Shape

```mermaid
flowchart LR
  guide -->|"surveys the app, writes"| maps[feature maps]
  lint -->|"checks commands and shape"| maps
  agent -->|"reads"| maps
  agent -->|"drives with commands"| app
  agent -->|"done: its claim"| verdict
  verdict --> report[report in the PR]
  report --> reviewer
```

## Docs

| Doc                                                 | Covers                                                                            |
| --------------------------------------------------- | --------------------------------------------------------------------------------- |
| [Feature maps](./feature-maps.md)                   | The feature file, the index, what `lint` checks, the skill template and the guide |
| [Verdicts and the report](./verdicts-and-report.md) | `done`, warnings, the report, and what is removed                                 |

## Decisions

- **wringer has one job: an agent drives an app and checks its change.** A full run-through of every
  feature is one more agent using the same commands and maps. wringer has no command, file or rule
  for it.
- **Speed work waits for a measurement.** Once the checks are off a command's path, the builder
  times a drive command on a 2-vCPU machine, and takes off the time its driver spent on the app.
  What is left is the command's overhead. A design for commands served by the supervisor follows
  only when that overhead is more than 150 ms.
- **The check named `gate` leaves the checks that `main` requires.** `bun verify lint` joins the
  scripts that CI runs on each pull request and that `bun run check` runs. The verify workflow and
  the gate's package script are deleted, and the other required check, `pr / checks`, stays. The
  pull request that deletes the workflow can never report `gate`, so the ruleset of `main` drops the
  check once that pull request's other checks pass, just before it merges.

## Designer's calls and assumptions

- **Both docs ship in one breaking release, with no compatibility mode.** The release changes the
  registry, the feature files, the report and the envelope, which moves to version 2. A repo moves
  to the release by rewriting its feature files as maps, with `guide create`, in the pull request
  that takes the new version. Reading old registries and old feature files would keep the removed
  code.
- **Assumes a 2-vCPU machine can be stood in for.** The builder may measure on any machine held to 2
  CPUs, against a generated repo of 13,000 tracked files, and gives the machine and the figures in
  the pull request.
