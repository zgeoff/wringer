# Target access

The repo sets a target's access to `read-write` or `read-only`, whether wringer starts the app or attaches to it. Wringer checks effects at admission for commands that touch the target and in driver methods wrapped with `fence`. A target can grant a specific operation that a driver would otherwise treat as a write. Wringer treats the agent's raw `exec` as a write.

A target is where the app runs, and a run is a supervised session on that target. An effect is the `read` or `write` classification wringer uses for an access check. A driver handles one way to reach or observe the app. [The overview](./overview.md) shows how commands reach drivers and their services.

## Command admission

Wringer takes `access` from the selected target's definition. A repo command or action can further restrict where it runs with `targets`. When planning admission, wringer checks `targets` before requiring a run, because starting one cannot clear `target-not-allowed`.

When admission depends on effect, wringer checks it after preparing the arguments and before running the body. Repo and driver commands can compute it from parsed arguments with `decideEffect`, and driver commands can use the target's configuration. Without a computed or declared effect, wringer assumes `write`. An effect refusal returns `read-only`, exit code `3` and the target's `refusalHint` or the default hint.

Use `touchesTarget: false` for a command whose effects belong elsewhere. `publish` can write to the PR from a read-only target because the declaration skips admission by effect. Client methods wrapped with `fence` still enforce access.

## Driver calls

An admitted action can still ask a driver to write. On a read-only client, `fence` lets a method send the operation only if the driver classifies it as `read`. Keep that check on the client, since the supervisor relies on it. When a driver command touches the target by calling the transport directly, admission supplies the effect check, so use the same classification as the client. `doctor` checks and the target's `revision` callback get read-only clients even on a read-write target.

Keep a grant tied to what the driver will act on. HTTP treats `GET`, `HEAD` and `OPTIONS` as reads and matches grants in `readOnly.allow` by endpoint, method and path. A grant without an endpoint belongs to the default endpoint. Require the endpoint's origin and have the transport honor `redirect: 'manual'` to keep writes on the checked request. MCP classifies tool calls to a chosen server using its configured `readTools`. The server's `readOnlyHint` is descriptive. An unresolved MCP server or an admitted HTTP request with credentials in its URL gets a `usage` refusal before the request goes out.

Wringer matches browser grants at admission by role and name in `readOnly.allow`. A snapshot ref can qualify inside an action because the client can resolve it to a role and name. To match a grant, the client checks the active tab's origin against the listed endpoint origins. For granted calls, keep the page service's origin check after the wait for the control, because the tab can navigate during the wait. Keep `browser goto` scoped to paths on the selected endpoint to reject script URLs.

Select write execution with `--write` in `db query` or `write: true` on a client call. An exact match on trimmed SQL in `readOnly.allow` admits that declared write through the target check. For a query declared as a read, preserve both the database's read-only mode and the SQL checks for side effects that mode permits. Keep a PostgreSQL read to one caller statement so it stays inside its read-only transaction. When the driver detects an undeclared write, it returns `read-only` on a read-only client and `usage` on a read-write client. When the database itself returns a read-only failure for a declared write, the driver reports `environment`.

## Raw execution

The built-in `exec` needs a run and declares a write. The wrapper for repo code rejects raw execution on read-only access before calling the host, even for commands without a run. The wrapper treats arbitrary programs as writes because their arguments give it no reliable effect. The terminal driver likewise treats starting or controlling a program as a write while allowing the agent to observe a session.

A driver can label a process it builds as a read, as the database driver does when it prepares a query for an external SQL client. The driver and its service get an execution wrapper that checks the process effect on read-only access and passes access to the host. Preserve both values. SSH selects a configured `readOnlyUser` on read-only access, including when a stream recorder follows output. The local host uses the current process's permissions, so the wrappers must enforce the policy before handing work to the host.
