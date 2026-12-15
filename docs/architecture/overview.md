# wringer

The agent runs each verify command in one CLI invocation, while a run can span commands. The run supervisor keeps the services that need to stay alive, and the worktree keeps the records that later commands need. The agent can check an app that wringer starts or one that is already deployed. The agent records what it checked, and publishing uses those records even after the run ends.

```mermaid
flowchart LR
    Agent["The agent"] -->|command| CLI["Verify CLI"]
    CLI -->|parsed request| Dispatch["Command dispatcher"]
    Dispatch <-->|local handler and its outcome| Work["Command work"]
    Work <-->|driver service request and reply| Service["Run supervisor"]
    Dispatch -->|settled outcome| Result["Result envelope"]
    Result -->|output and exit code| Agent
```

Wringer reaches the app using the target's configuration. A run is one session on one target. The registry is the repo's declaration of its targets, commands and features. A driver can add commands for one way to reach the app and supply a service for the length of a run. A feature names the part of the app the agent checks, and a verdict records what the agent says it checked. A result envelope is the structured command answer.

See [run ownership](./run-ownership.md) before changing who starts, stops or recovers a run. See [target access](./target-access.md) and [deadlines and cancellation](./deadlines-and-cancellation.md) before changing what a command or a driver call can do. See [secret handling](./secret-handling.md) before adding a value that crosses processes or reaches output. See [verification records](./verification-records.md) before changing what a verdict can cite, and [publishing](./publishing.md) before changing what leaves the worktree.

## Command results

The CLI parses a command against the repo's registry. A CLI parse refusal returns an envelope before dispatch and leaves no run record. The dispatcher uses global flags or saved choices for the target and feature, defaulting to the first registered target when it uses neither target choice. Preserve the target, run and feature a drive started with so a concurrent `use` cannot move its evidence.

A driver command needs a compatible run marked `running` and configuration for its driver on that target. A repo command that needs no run can use configured driver clients on a compatible run marked `running`. Without one, its driver clients refuse calls and its exec still follows the target's access rules. On a run, keep missing or failed `doctor` checks as warnings for commands that expect a doctor pass, so the agent can keep investigating.

The dispatcher checks returned data against the command's schema and reports success or failure in the envelope. When it associates the answer with a run, a failed log write replaces the command's outcome, so the agent cannot receive a success that the log failed to record. Progress events can arrive before the answer. For a command with `--get`, the CLI sends the rendered envelope and any printed events to stderr, so stdout holds the selected value on success and stays empty on failure.

## Processes and hosts

```mermaid
flowchart LR
    CLI["Verify CLI"] -->|starts detached| Supervisor["Run supervisor"]
    CLI <-->|Unix socket| Supervisor
    CLI <-->|local Git and files| Worktree["Worktree"]
    Supervisor <-->|run files| Worktree
    Supervisor -->|starts and stops| Launch["Launched app"]
    Supervisor -->|owns| Services["Driver services"]
    Services -->|driver protocol| App["App endpoints"]
    CLI -->|direct driver calls| App
    Launch -->|output| Supervisor
    Deployed["Deployed app"] -->|exposes| App
    CLI -->|local or SSH execution| Host["Target execution host"]
    Services -->|local or SSH execution| Host
    CLI -->|reads and writes PR description| PR["GitHub"]
    CLI -->|optional evidence upload| Files["File host"]
```

The supervisor runs the same repo CLI in a detached process, so it loads the same registry and can outlive the invocation that started it. For a launch target it starts the app locally and gets the endpoints from the launch plan's readiness check. For an attach target it resolves any configured endpoints and owns the driver services while the deployment runs independently. Choosing SSH for target execution leaves app launch and the worktree's Git and disk access local.

On a branch, `report` and `publish` can read its verdicts without a run. To write, `publish` needs verdicts to report and an open pull request. It uses GitHub's API for the description and the registry's uploader for eligible evidence. Upload eligibility depends on the verdict's recorded target policy and the current registry, so local verdicts stay ineligible for evidence uploads after a policy change.

## State between commands

The worktree keeps the selected target and feature, the current run per target, and saved stream positions for a specific run. A stream position is a byte offset, so carry its run identity with it when reading from that offset.

The run log holds lifecycle and doctor events and command envelopes. The envelope from a successful `done` holds or points to its verdict. Rebuild the run manifest from the log if they disagree. Stream records and child output stay on disk with the run, while live browser pages and terminal sessions belong to the supervisor's services. Keep the run's private secrets apart from evidence, which can leave the worktree.

The worktree keeps evidence files and payloads moved out of envelopes to meet the data limit. Keep a run's payloads with the records that refer to them. The worktree also holds a log for failures that arrive late without a run and a cache of uploaded links for later publishes. The file host holds the uploaded bytes, and GitHub holds the published report. Read verdicts from the worktree when building another report.
