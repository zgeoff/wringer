# The terminal driver

The terminal driver starts programs on the supervisor's machine, even when you use an SSH target.
See the [package README](../../packages/terminal/README.md) for registry wiring. Run each command
with `--help` to see its flags.

## Read-only targets

Use a read-write target to start a terminal program, even if you only need to read its screen. See
[target access](../architecture/target-access.md#raw-execution) for how wringer treats starting and
controlling programs.

## Screen engine

If you need `terminal wait` to match a whole label, set the terminal width so the label fits on one
row. `terminal wait` matches each visible row separately, even when the returned screen text shows
the label on one line.

## Secrets

Use disposable credentials when you test a program that might echo what you type. See
[secret handling](../architecture/secret-handling.md#output) before sharing terminal output.

## Retrying after an interrupted command

If `terminal start` times out or you lose its reply, retrying can start a second copy. The first
call can still be in progress when you list sessions. See
[deadlines and cancellation](../architecture/deadlines-and-cancellation.md#confirmation-from-driver-services)
for what you can confirm after a timeout.

1. Run `terminal list` before retrying. If the first call created a session, use that session.

If `terminal type`, `terminal press` or a wait that follows fails, the input can still have reached
the app. Sending it again can repeat a change.

1. Run `terminal screen` for the affected session.
2. If the screen leaves the result unclear, check the app's state before sending more input.
3. If the app still needs input, send only what is missing.

When you stop a terminal session, the program exits and you can lose unsaved work. You can still
read the last screen while the same run is live. A new run starts with no terminal sessions. See
[run ownership](../architecture/run-ownership.md#run-supervisor) for when wringer stops driver
services.
