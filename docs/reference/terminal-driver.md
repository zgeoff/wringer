# The terminal driver

The terminal driver starts programs on the supervisor's machine, even when you use an SSH target.
See the [package README](../../packages/terminal/README.md) for how to add the driver to your
registry. Run each command with `--help` to see its flags.

## Read-only targets

Use a read-write target for `terminal start`. To inspect an existing session on a read-only target,
use `terminal screen`. See the
[rules for running programs](../architecture/target-access.md#raw-execution).

## Screen engine

To match a whole label with `terminal wait`, set the terminal width so the label fits on one row.
`terminal wait` matches each visible row separately, even if you see the label on one line in the
returned screen text. Run `terminal wait --help` for match options.

## Secrets

Use disposable credentials when you test a program that might echo what you type. See
[secret handling](../architecture/secret-handling.md#output) before sharing terminal output.

## Retrying after an interrupted command

If `terminal start` times out or you lose its reply, you can start a second copy by retrying. When
you list sessions, the first call can still be in progress. See
[deadlines and cancellation](../architecture/deadlines-and-cancellation.md#confirmation-from-driver-services)
for what you can confirm after a timeout.

1. Run `terminal list` before retrying. If the first call created a session, use that session.

If `terminal type`, `terminal press` or a wait that follows fails, the app may have received the
input. If you send the same input again, you can repeat a change.

1. Run `terminal screen` for the affected session.
2. If you can't tell what happened from the screen, check the app's state before sending more input.
3. If the app still needs input, send only what is missing.

You can lose unsaved work when you stop a terminal session because the program exits. You can still
read the last screen while the same run is live. When you start a new run, you have no terminal
sessions. See [run ownership](../architecture/run-ownership.md#run-supervisor) for when wringer
stops driver services.
