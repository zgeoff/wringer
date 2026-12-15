# Run ownership

Wringer locks changes to the current run and uses a run supervisor to manage its resources between
commands. The run log records what happened so another command can recover when the supervisor
disappears. A run can still be current after it ends, and a run recorded as running can lose its
supervisor.

```mermaid
stateDiagram-v2
    [*] --> starting: run-started
    starting --> running: run-ready
    starting --> crashed: crashed
    running --> crashed: crashed
    starting --> ended: run-ended
    running --> ended: run-ended
    crashed --> ended: run-ended
```

The current run is the run ID that the worktree's pointer names for a target. The run supervisor is
the detached process that owns the resources wringer starts for a run. The manifest is a snapshot
derived from the run log.

The [overview](./overview.md) explains how the CLI reaches the supervisor.
[Deadlines and cancellation](./deadlines-and-cancellation.md) explains what a timed-out call can
confirm.

## Target lock

Hold the target lock from reading the pointer for a lifecycle decision through reuse, replacement or
stop, including the wait for readiness on a new start. A read before locking can give both commands
stale state. An expired lock wait fails with an `environment` error. The lock is scoped to the
target name in the worktree's state store, so different targets can progress independently. Merge
pointer changes into the latest state under the separate pointer lock so a command on one target
preserves changes made by another.

Without `--restart`, `up` and `attach` reuse a run recorded as running when its supervisor answers,
preserving the run ID and its doctor result. With `--restart`, they request a stop before replacing
that run. They also request a stop before replacing a reachable run they read as `starting`. For
commands that need a run, the run check requires recorded status `running` and otherwise returns
`not-running`. An older-format run also blocks starts and commands that need a run. The agent can
still inspect it with `status` or clear it with `down` or `detach`.

## Run supervisor

`up` and `down` manage a launch target's app as well as its driver services. `attach` and `detach`
manage the driver services around an app that wringer leaves running. Wringer returns `usage` when
the command and target mode disagree.

Write `run-started` before publishing the pointer so a caller can identify an interrupted start even
if the CLI exits before spawning the supervisor. The supervisor advertises its socket once it is
listening, so it can answer a stop during startup. The starting CLI waits for `run-ready` in the
log, which covers target setup and driver services. It records a crash if spawning fails or it sees
the supervisor exit with the run still marked `starting`. If the CLI abandons readiness, it makes a
bounded stop attempt for a run that still looks live, even past the CLI's deadline.

Keep cleanup with the supervisor that started the resources. Register each started service before
checking for cancellation so a concurrent stop can reach it, and refuse duplicate service keys so
one instance cannot replace another in the cleanup list. The first shutdown event sets the initial
reason, and later stops wait for the same result. The supervisor settles the app's stop before
stopping services so recorders can see the app's final output. Keep commands available for cleanup
of services that finish starting before the shutdown wait expires.

If cleanup during shutdown fails or startup ignores cancellation beyond the wait, the supervisor
tries to record a crash and returns an error to the stop caller because resources can still be up.
If startup settles late, the supervisor attempts another cleanup. A successful stop reply follows
the final log and manifest writes, so `down` and `detach` can clear the pointer. If a final write
fails, the supervisor still closes its socket, and the stop caller gets an error and leaves the
pointer for a later attempt.

## Run log and recovery

Lifecycle commands treat a missing socket record, a missing socket or a refused connection as a gone
supervisor. If the starting CLI dies after spawning the supervisor, recovery can see a missing
record while the supervisor is still opening its socket. A timeout or other transport failure leaves
liveness uncertain. Start and stop fail with the pointer intact on such failures when calling the
current supervisor. `status` probes runs recorded as running and keeps their recorded status if the
probe is inconclusive.

When the supervisor is gone, a start can record a crash for a run still marked live and create a
fresh run. A stop can record the crash and clear the pointer, while `status` can record the crash
without clearing it. These repairs settle the record and leave any surviving resources for separate
cleanup. Where `setpriv` is available, wringer uses it to request a parent-death signal for the app.

Check the latest recorded status under the same run lock as the append. A probe can find the socket
gone after the supervisor wrote `run-ended`, so the writer drops the stale `crashed` event and
`status` reads the result back. Build the manifest under the same lock from a fresh log read so an
older snapshot cannot overwrite a newer one. Readers count complete lines, and the next append
removes an unfinished tail before writing. Wringer refuses a malformed complete line in a
current-format log because it cannot safely derive the run's state from it.
