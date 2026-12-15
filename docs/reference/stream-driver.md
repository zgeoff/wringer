# The stream driver

The stream driver records app logs for a run. Choose a source based on where your app writes its
logs. Keep the original logs if you need a complete record, because the recorder can fall behind
and drop lines.

## Sources

- Leave `sources` unset to record the app log when Wringer launches the app in the same run. For an
  attached app, configure a source explicitly.
- Choose a `file` source when the supervisor can open the log directly. Even on an SSH target,
  the supervisor reads the file on the machine running Wringer.
- Choose a `command` source when you need a log reader on the target host. Use a command that
  keeps running and sends the lines you need to standard output. Limit the command to reading logs
  because Wringer runs the configured command even on a
  [read-only target](../architecture/target-access.md#raw-execution).

Even when `doctor` passes, the recorder can shorten long lines or drop lines under load. You can
find the number of dropped lines in the drop notice.

## Cursors

The default starting point is in the [stream package README](../../packages/stream/README.md#features).
The options for setting it are in `stream read --help`.

## Missing lines

A read can finish before the recorder writes the line your action triggered. You can pick up a late
line with another read from the same starting point.

For lines an attached app writes after recording stops, you need the app's own log. If the recorder
fails to finish writing during `down` or `detach`, the original source may still hold the unwritten
lines. For how to recover the run itself, see
[Run ownership](../architecture/run-ownership.md#run-log-and-recovery).
