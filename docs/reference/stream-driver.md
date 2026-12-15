# The stream driver

The stream driver records app logs for a run. Choose a source based on where your app writes its
logs. Keep the original logs if you need a complete record, because the recorder can fall behind and
drop lines.

## Sources

- Leave `sources` unset to record the app log when Wringer launches the app in the same run. For an
  attached app, configure a source explicitly.
- Choose a `file` source when the supervisor can open the log directly. Even on an SSH target, the
  supervisor reads the file on the machine running Wringer.
- Choose a `command` source when you need a log reader on the target host. Use a command that keeps
  running and sends the lines you need to standard output. Limit the command to reading logs because
  Wringer runs the configured command even on a
  [read-only target](../architecture/target-access.md#raw-execution).

Even when `doctor` passes, the recorder can shorten long lines or drop lines under load. Check the
drop notice for the number of dropped lines.

## Cursors

See the [stream package README](../../packages/stream/README.md#features) for the default starting
point. Run `stream read --help` for the options to set the starting point.

## Missing lines

A read can finish before the recorder writes the line your action triggered. To pick up a late line,
read again from the same starting point.

If an attached app writes lines after recording stops, read the app's own log for those lines. If
the recorder fails to finish writing during `down` or `detach`, the original source may still hold
the unwritten lines. To recover the run itself, see
[Run ownership](../architecture/run-ownership.md#run-log-and-recovery).
