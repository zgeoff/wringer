# Deadlines and cancellation

Wringer gives a command one deadline and uses it to signal the parts that do its work. Wringer can stop waiting at the deadline, while the part doing the work controls how it stops. On a command timeout, wringer gives the supervisor a bounded time to confirm cancellation of service calls still pending when the command signal fired. Late failures can reach the agent through a log after the command answers.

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

Wringer starts the timer after reading the initial command context. The agent can override the default with `--timeout-ms`, and the CLI rejects values the timer cannot represent. Wringer sends the supervisor an absolute deadline with service calls so time spent before they arrive still counts. The driver session reads the time left on demand, down to zero, so successive calls spend the same budget.

Keep the signal and the deadline together when taking a smaller budget. A `doctor` check uses the earlier of its own deadline and the enclosing command's for its driver sessions and host execs. A driver can give a wait its own deadline signal, as HTTP does for headers and body, or finish polling early enough to return the last observation.

Check for expiry at the point where work can still be refused. Wringer checks when planning the command, before spawning a host process, and before sending a service request. The browser checks again when an action reaches the head of its queue, so an action that expired while waiting cannot land. Keep the checks after preparation that can use up the budget. `up` checks after reading the worktree and before creating the run. `publish` checks after uploads and before updating the pull request.

## Confirmation from driver services

The supervisor schedules a service method's abort ahead of the caller's deadline when time allows, so the method can stop and reply. A caller disconnect also signals the method. Keep the reply tied to the stop when an action can still land. When the queue handles an active browser action's cancellation, it tries to close the page before replying. On cancellation, the queue reports `environment` for an action marked as landed even if the page closes. If the page fails to close in time, the browser reports `environment` and refuses work through that queue.

When the command times out, wringer waits for service calls still pending when the command signal fired. A call that settled earlier, including one cancelled by a `doctor` check's shorter deadline, is outside that wait. A failure other than `timeout` from a pending call takes precedence over the command timeout. If a service call's reply wait expires, that call fails with `environment` because the work may still run. Supervisor control requests such as ping and stop carry no service deadline and return `timeout` if the reply wait runs out.

## Processes and databases

The local host uses the signal to kill the process group, including any children still in it. On abort, SSH exec makes a separate, bounded stop attempt against the remote process group because killing the local SSH process can leave the remote command running. Command execs sit outside the supervisor confirmation wait, so their cleanup can finish after the answer. The supervisor gives a service's own host execs a separate lifetime so its shutdown can still run commands after startup is cancelled.

Enforce the budget where a database statement runs. The direct Postgres client counts connection and timeout setup against the budget and proceeds only if the server timeout fits at the end of setup. It also tries to cancel from a separate connection on abort, so the server timeout still matters when Postgres refuses that connection. With `psql`, Postgres checks the time left after transport startup and refuses to proceed if none is left, even if the abort never reaches `psql`. The driver refuses multiple statements in one `psql` query because the server timeout applies per statement. Direct SQLite checks before starting and runs the statement synchronously to completion.

## Failures after the answer

The CLI prints the answer without waiting for late work, and wringer stops emitting progress once it settles the outcome. If command work left pending by a timeout fails, wringer tries to append a scrubbed `late-failure` record to the run named in the answer. Wringer uses the state directory's late-failure log if there is no run for that record. Dispatch skips the record for a late success, the same error object used to settle the command, or a second `timeout`. An SSH stop failure can add detail to the host's timeout while still using the `timeout` code, so it can fall under that last rule.

Keep the run that owns the cleanup with the work. An expired `doctor` check records its late failure in the run it checked. If a start fails and stopping the abandoned run fails as well, wringer records the stop failure in that run. The direct Postgres client sends background cancellation diagnostics to standard error. The browser reports failures closing a context that a reset has already replaced to the supervisor's log.
