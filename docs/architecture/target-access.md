# Target access

Set a target's access to `read-write` or `read-only` in the repo, whether wringer starts the app or
attaches to it. Wringer checks effects at admission for commands that touch the target and in driver
methods wrapped with `fence`. On a target, you can grant access to a specific operation that the
driver would otherwise treat as a write. Wringer treats the agent's raw `exec` as a write.

A target is where the app runs, and a run is a supervised session on that target. An effect is the
`read` or `write` classification wringer uses for an access check. A driver handles one way to reach
or observe the app. See the [overview](./overview.md) for how commands reach drivers and their
services.

## Command admission

Wringer takes `access` from the selected target's definition. To limit which targets a repo command
or action can run on, set `targets`. Wringer checks `targets` before requiring a run because
starting a run cannot clear `target-not-allowed`.

When admission depends on the effect, wringer checks the effect after preparing the arguments and
before running the command body. To compute the effect from parsed arguments in a repo or driver
command, use `decideEffect`. In driver commands, you can also use the target's configuration.
Without a computed or declared effect, wringer assumes `write`. When wringer refuses a command based
on its effect, it returns `read-only` with exit code `3` and the target's `refusalHint` or the
default hint.

Use `touchesTarget: false` for a command whose effects belong elsewhere. `publish` can write to the
PR from a read-only target because wringer skips the effect check at admission for commands with
that declaration. Client methods wrapped with `fence` still enforce access.

## Driver calls

An admitted action can still ask a driver to write. On a read-only client, `fence` blocks the
operation unless the driver classifies it as `read`. Keep that check on the client, since the
supervisor relies on it. When a driver command calls the transport directly to touch the target, use
the same effect classification as the client because wringer checks the effect at admission.
`doctor` checks and the target's `revision` callback get read-only clients even on a read-write
target.

Scope each grant to the operation the driver will perform. See the
[HTTP driver](../reference/http-driver.md#target-config) for read methods and grants. Require the
endpoint's origin and have the transport honor `redirect: 'manual'` so writes stay on the request
wringer checked. The MCP driver classifies tool calls using the chosen server's configured
`readTools`. Treat the server's `readOnlyHint` as descriptive. If wringer cannot resolve the MCP
server, it returns `usage` before sending a request.

Wringer matches browser grants at admission by role and name in `readOnly.allow`. A snapshot ref can
qualify inside an action because the client can resolve it to a role and name. To match a grant, the
client checks the active tab's origin against the listed endpoint origins. For granted calls, keep
the page service's origin check after the wait for the control, because the tab can navigate during
the wait. Keep `browser goto` scoped to paths on the selected endpoint to reject script URLs.

Declare a write with `--write` in `db query` or `write: true` on a client call. To pass the target
check for a declared write, match the trimmed SQL exactly to an entry in `readOnly.allow`. For a
query declared as a read, keep the database in read-only mode and check the SQL for side effects
that the mode permits. For a PostgreSQL read, allow one statement from the caller so the read stays
within its read-only transaction. See the
[database driver](../reference/db-driver.md#reads-and-writes) for what to check when a write fails.

## Raw execution

The built-in `exec` needs a run and declares a write. The wrapper for repo code rejects raw
execution on read-only access before calling the host, even for commands without a run. The wrapper
treats arbitrary programs as writes because it cannot reliably infer their effects from their
arguments. The terminal driver treats starting or controlling a program as a write while allowing
the agent to observe a session.

A driver can label a process it builds as a read, as the database driver does when it prepares a
query for an external SQL client. The driver and its service use an execution wrapper. On read-only
targets, check the process effect in that wrapper. Pass target access to the host. With read-only
access, SSH uses the configured `readOnlyUser` if set, even when a stream recorder follows the
output. The local host uses the current process's permissions, so the wrappers must enforce the
policy before handing work to the host.
