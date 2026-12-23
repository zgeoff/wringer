# Run ownership

Wringer locks changes to the current run and uses a run supervisor to manage its resources between
commands. If the supervisor disappears, another command can recover from the run log. A run can
still be current after it ends, and a run recorded as running can lose its supervisor.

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

Find the current run ID for a target in the worktree's pointer. The run supervisor is the detached
process that owns the resources wringer starts for a run. The manifest is a snapshot derived from
the run log.

To see how the CLI reaches the supervisor, read the [overview](./overview.md). To see what you can
confirm after a call times out, read [Deadlines and cancellation](./deadlines-and-cancellation.md).

## Target lock

Take the target lock before reading the pointer for a lifecycle decision, or both commands can read
stale state. Hold it through reuse, replacement or stop, including the wait for a new run to be
ready. If the wait for the lock expires first, wringer returns `environment`. If the command
deadline comes first, wringer returns `timeout`. Key the lock by target name so commands on
different targets can proceed independently. Merge pointer changes into the latest state under the
separate pointer lock so commands on different targets preserve each other's changes.

Without `--restart`, `up` and `attach` reuse a run recorded as running when its supervisor answers,
preserving the run ID and its doctor result. With `--restart`, they request a stop before replacing
that run. They also request a stop before replacing a reachable run recorded as `starting`, and wait
for a run that is already stopping, such as after its app crashed, before replacing it. If a command
needs a run, the run check returns `not-running` unless the recorded status is `running`. An
older-format run blocks starts and commands that need a run. Inspect it with `status`, or clear it
with `down` or `detach`.

## Run supervisor

`up` and `down` manage a launch target's app and driver services. `attach` and `detach` manage the
driver services around an app that wringer leaves running. Wringer returns `usage` when the command
and target mode disagree.

Run configured driver installers before writing any new run record or pointer. Write `run-started`
before saving the pointer so a caller can identify an interrupted start even if the CLI exits before
spawning the supervisor. Have the supervisor publish its socket once it is listening so it can
answer a stop during startup. The CLI that started the run waits for `run-ready` in the log.
Readiness covers target setup and driver services. The CLI records a crash if it fails to spawn the
supervisor or sees the supervisor exit with the run still marked `starting`. If the CLI stops
waiting for readiness and the run still looks live, the CLI tries to stop the run for a limited
time, even past its own deadline.

Keep cleanup with the supervisor that started the resources. Register each started service before
checking for cancellation so a concurrent stop can reach it, and refuse duplicate service keys so
one instance cannot replace another in the cleanup list. The first shutdown event sets the initial
reason, and later stops wait for the same result. Wait for the app's stop to finish before stopping
services so recorders can see the app's final output. Keep cleanup commands available for services
that finish starting before the shutdown wait expires.

If cleanup during shutdown fails or startup ignores cancellation beyond the wait, the supervisor
tries to record a crash and returns an error to the stop caller because resources can still be up.
If startup finishes late, the supervisor attempts another cleanup. Reply to a stop with success
after the final log and manifest writes so `down` and `detach` can clear the pointer. If a final
write fails, the supervisor still closes its socket, and the stop caller gets an error and leaves
the pointer for a later attempt.

## Windows

Windows has no process groups, so wringer puts each process it starts in a job object, which also
holds everything that process starts. Wringer kills through the handles it holds, so it cannot hit
another process that took over an ID. A child that the app starts in the instant before the app
joins its job escapes the stop.

Windows has no `SIGTERM`, so a stop ends the app at once. To let the app save its state first, give
the launch plan a `stop` command. The app then gets the usual grace period to exit by itself.

The supervisor listens on a named pipe. It writes the pipe's name and a random key to the file where
the socket sits on Linux and macOS. Other accounts can list pipe names, and can take a name that a
crashed supervisor left free. Before a caller sends a request, it makes the supervisor prove that it
knows the key. A wrong answer counts as a gone supervisor.

Use a worktree from Windows or from WSL, never from both. A process ID, a lock and a pipe on one
side mean nothing on the other.

## Run log and recovery

Lifecycle commands treat a missing socket record, a missing socket or a refused connection as a gone
supervisor. If the CLI dies after spawning the supervisor, the next command can find the socket
record missing while the supervisor is still opening its socket. If a call to the current supervisor
times out or hits another transport failure, the caller cannot tell whether the supervisor is alive.
On those failures, start and stop leave the pointer in place and return an error. `status` probes
runs recorded as running and keeps their recorded status if the probe is inconclusive.

When the supervisor is gone, a start can record a crash for a run still marked live and create a
fresh run. A stop can record the crash and clear the pointer, while `status` can record the crash
without clearing it. Clean up any surviving resources separately. Where `setpriv` is available,
wringer uses it to request a parent-death signal for the app. On Windows, the app's job object ends
the app when the supervisor exits.

Check the latest recorded status under the same run lock as the append. If a probe finds the socket
gone after the supervisor wrote `run-ended`, drop the stale `crashed` event and have `status` read
the result back. Read the log again and build the manifest under the same lock so an older snapshot
cannot overwrite a newer one. Count only complete lines when reading the log. Remove any unfinished
tail before appending to the log. Wringer cannot safely derive the run's state from a malformed
complete line, so it refuses such a line in a current-format log.
