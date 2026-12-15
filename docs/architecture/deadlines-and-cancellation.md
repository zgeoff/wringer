# Deadlines and cancellation

Wringer uses one deadline per command to signal the parts that do the work. Wringer can stop waiting at the deadline. Each part controls how it stops its own work. On timeout, wringer waits a limited time for supervisor replies to service calls that were still pending when the command's abort signal fired. The agent can find late failures in a log after the CLI prints the answer.

```mermaid
flowchart LR
    Command[Command deadline] -->|Abort signal| Driver[Driver session]
    Driver -->|Remaining time| IO[Driver I/O]
    Command -->|Abort signal| Host[Target host exec]
    Driver -->|Abort signal| Host
    Driver -->|Absolute deadline| Supervisor[Run supervisor]
    Supervisor -->|Abort signal| Service[Driver service method]
    Service -->|Call result| Supervisor
    Supervisor -->|Reply| Command
```

The run supervisor keeps driver services alive between commands. A driver session is the command's view of a driver, with the budget for that invocation. See [run ownership](./run-ownership.md) for the supervisor's role in starting and stopping the run.

## The command budget

Wringer starts the timer after reading the initial command context. Use `--timeout-ms` to override the default. The CLI rejects values the timer cannot represent. Wringer sends the supervisor an absolute deadline with service calls so time spent before they arrive still counts. Successive calls share the same budget. The driver session reads the time left on demand and reports zero once the budget runs out.

Keep the signal and the deadline together when taking a smaller budget. A `doctor` check uses the earlier of its own deadline and the command's deadline for driver sessions and host execs. If you need a shorter wait in a driver, use a separate deadline signal, as HTTP does for headers and body. You can also finish polling early enough to return the last observation.

Check for expiry at the point where work can still be refused. Wringer checks when planning the command, before spawning a host process, and before sending a service request. The browser checks again when an action reaches the head of its queue, so an action that expired while waiting cannot land. Keep the checks after preparation that can use up the budget. `up` checks after reading the worktree and before creating the run. `publish` checks after uploads and before updating the pull request.

## Confirmation from driver services

The supervisor schedules a service method's abort ahead of the caller's deadline when time allows, so the method can stop and reply. A caller disconnect also signals the method. When an action can still land, wait for the stop attempt before replying. When the queue handles cancellation for an active browser action, it tries to close the page before replying. On cancellation, the queue reports `environment` for an action marked as landed even if the page closes. If the page fails to close in time, the browser reports `environment` and refuses work through that queue.

When the command times out, wringer waits for service calls still pending when the command signal fired. Wringer skips calls that settled before that signal, including calls cancelled by a `doctor` check's shorter deadline. A failure other than `timeout` from a pending call takes precedence over the command timeout. If wringer runs out of time waiting for a service reply, it reports `environment` for that call because the work may still run. Supervisor control requests such as ping and stop carry no service deadline and return `timeout` if the reply wait runs out.

## Processes and databases

On abort, the local host kills the process group, including any child processes still in the group. On abort, SSH exec makes a separate, bounded stop attempt against the remote process group because killing the local SSH process can leave the remote command running. Wringer leaves command execs out of the wait for supervisor confirmation, so their cleanup can finish after the CLI prints the answer. The supervisor runs a service's own host execs with a separate lifetime so the service can still run commands at shutdown even if startup was cancelled.

Enforce the budget on the Postgres server. The direct Postgres client counts connection and timeout setup against the budget and proceeds only if the server timeout fits at the end of setup. On abort, the client tries to cancel from a separate connection. The server timeout still applies if Postgres refuses that connection. With `psql`, Postgres checks the time left after transport startup and refuses to proceed if none is left, even if the abort never reaches `psql`. The driver refuses multiple statements in one `psql` query because the server timeout applies per statement. The direct SQLite client checks the deadline, then runs the statement synchronously to completion.

## Failures after the answer

The CLI prints the answer without waiting for late work, and wringer stops emitting progress once it settles the outcome. If command work left pending by a timeout fails, wringer tries to append a scrubbed `late-failure` record to the run named in the answer. Wringer uses the state directory's late-failure log if there is no run for that record. Dispatch skips the record for a late success, the same error object used to settle the command, or a second `timeout`. If an SSH stop fails, the host can add detail to its timeout error and keep the `timeout` code. Dispatch can skip the record under the rule for a second `timeout`.

Record late cleanup failures in the run that owns the work. When a `doctor` check expires, wringer records any late failure from the check in the run it checked. If a start fails and stopping the abandoned run fails as well, wringer records the stop failure in that run. The direct Postgres client sends background cancellation diagnostics to standard error. When a reset has already replaced a context, the browser reports any failure to close that context in the supervisor's log.
