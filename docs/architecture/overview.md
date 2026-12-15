# wringer

The agent runs each verify command in one CLI invocation. A run can span commands. The run supervisor keeps services alive when they need to span commands. Later commands read the records saved in the worktree. The agent can check an app that wringer starts or an app that has been deployed. The agent records what it checked and can use those records to publish even after the run ends.

```mermaid
flowchart LR
    Agent["The agent"] -->|command| CLI["Verify CLI"]
    CLI -->|parsed request| Dispatch["Command dispatcher"]
    Dispatch <-->|local handler and its outcome| Work["Command work"]
    Work <-->|driver service request and reply| Service["Run supervisor"]
    Dispatch -->|settled outcome| Result["Result envelope"]
    Result -->|output and exit code| Agent
```

Wringer reaches the app using the target's configuration. A run is one session on one target. The repo declares its targets, commands and features in the registry. A driver can add commands for one way to reach the app and supply a service for the run. A feature identifies the part of the app the agent checks. In a verdict, the agent states what it checked. A result envelope is the structured response to a command.

See [run ownership](./run-ownership.md) before changing who starts, stops or recovers a run. See [target access](./target-access.md) and [deadlines and cancellation](./deadlines-and-cancellation.md) before changing what a command or a driver call can do. See [secret handling](./secret-handling.md) before adding a value that crosses processes or reaches output. See [verification records](./verification-records.md) before changing what a verdict can cite, and [publishing](./publishing.md) before changing what leaves the worktree.

## Command results

The CLI parses a command against the repo's registry. If the CLI rejects a command during parsing, it returns an envelope before dispatch without writing a run record. The dispatcher uses global flags or saved choices to select the target and feature. Without a target flag or saved target, it uses the first registered target. Keep each drive's evidence tied to its original target, run and feature even if `use` changes the selection during the drive.

To run a driver command, use a compatible run marked `running` and configure the driver on that target. A repo command that needs no run can use configured driver clients on a compatible run marked `running`. Without a compatible run marked `running`, the repo command's driver clients refuse calls. Its exec still follows the target's access rules. For commands that expect `doctor` to pass on a run, warn when checks are missing or fail so the agent can keep investigating.

The dispatcher checks returned data against the command's schema and reports success or failure in the envelope. When the dispatcher associates a command with a run, it reports a failed log write in place of the command's outcome so the agent receives a success only if the dispatcher records it. Progress events can arrive before the answer. For a command with `--get`, the CLI sends the rendered envelope and any printed events to stderr, so stdout holds the selected value on success and stays empty on failure.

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

The supervisor runs the same repo CLI in a detached process, so it loads the same registry and can outlive the invocation that started it. For a launch target, the supervisor starts the app locally and gets the endpoints from the launch plan's readiness check. For an attach target, the supervisor resolves any configured endpoints and owns the driver services while the deployment runs independently. Choosing SSH for target execution leaves app launch and the worktree's Git and disk access local.

You can read a branch's verdicts with `report` or `publish` without a run. To publish, you need verdicts to report and an open pull request. The `publish` command writes the description through GitHub's API and uploads eligible evidence through the registry's uploader. Upload eligibility depends on the verdict's recorded target policy and the current registry, so local verdicts stay ineligible for evidence uploads after a policy change.

## State between commands

In the worktree, you can find the selected target and feature, the current run for each target, and saved stream positions for a specific run. A stream position is a byte offset. When you read from a saved offset, use the run it came from.

The run log holds lifecycle and doctor events and command envelopes. After a successful `done`, read the verdict from the envelope or follow its reference. If the run manifest disagrees with the log, rebuild the manifest from the log. Read stream records and child output from the run's files on disk. The supervisor's services own live browser pages and terminal sessions. Keep the run's private secrets apart from evidence, which can leave the worktree.

Look in the worktree for evidence files and for payloads moved out of envelopes to meet the data limit. Keep a run's payloads with the records that refer to them. In the worktree, you can find a log for failures that arrive late without a run and a cache of uploaded links for later `publish` commands. Find the uploaded bytes on the file host and the published report on GitHub. Read verdicts from the worktree when building another report.
