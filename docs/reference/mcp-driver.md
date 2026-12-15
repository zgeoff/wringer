# The MCP driver

You may discover connection problems after a run starts because Wringer connects to each server on
first use. Calls in the same run can share an HTTP session or a `stdio` child. If a write call fails
after the server receives it, the change can still take effect. For registry setup and sign-in, see
the [package README](../../packages/mcp/README.md#usage). Run `mcp call --help` for options.

## Commands

If `mcp call` reports a failure for a write, a retry can apply the change twice. The server can
finish the write after a [timeout](../architecture/deadlines-and-cancellation.md), or Wringer can
fail while saving evidence after the tool returns.

1. Check the affected state through a read-only tool or the app itself.
2. Retry only if the first call stopped without taking effect or the server guarantees safe retries.

After a transport failure during a call, Wringer opens a fresh connection on the next call to that
server. If your check depends on state held in the old HTTP session or `stdio` child, you may need
to set up that state again.

Wringer can finish `detach` or `down` even if the server fails to confirm that it ended the HTTP
session. If you need to reclaim resources tied to that session, check for them on the server.

## Read-only targets

Use `readTools` only for tools that are read-only for every argument they accept. When you add a
tool, you allow every argument it accepts, regardless of which ones you usually pass. See
[target access](../architecture/target-access.md#driver-calls).

## Secrets

Wringer saves tool arguments and results as evidence. If an argument or result contains a secret
Wringer does not know, the secret can appear in the evidence. See
[secret handling](../architecture/secret-handling.md#output).
