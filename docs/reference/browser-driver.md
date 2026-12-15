# The browser driver

For registry setup, start with the [browser package README](../../packages/browser/README.md). When
a command changes tabs, use the active tab's snapshot before acting on a ref. After a deadline
interrupts an action, check what changed in the app before retrying.

## Read-only targets

In the CLI, prefer a role and name for a control the grant covers. The CLI checks the grant before
the browser can look up a snapshot ref, so use a ref for a granted call only through the action
client. The driver can refuse a control in a popup on another origin because grants apply only on
configured endpoint origins. See [target access](../architecture/target-access.md#driver-calls).

## Snapshots and refs

Use a ref for a one-off action on the page you just inspected. When a repo action drives the same
control across runs, use a stable role and name so the action does not depend on snapshot numbering.

## Tabs

Check `openedTab` and `closedTab` in the action result after a click or key press. The driver
switches to a newly opened tab. When the active tab closes without opening another, the driver
returns to that tab's opener if the opener is still open, or picks a neighboring tab if one remains.

1. After a tab opens or closes, run `browser tabs` before using an index from an earlier listing.
2. If you need a different tab, switch to it with `browser tab <index>`.
3. Take a fresh snapshot before using a ref on the active tab.

## Downloads

When a click or key press starts a download, look for `download.url` and `download.fileName` in the
result. The driver closes a blank tab opened for the download and discards the file. When you need
the bytes, fetch the URL separately with any credentials the download requires.

## Recover after a timeout

When cancellation closes the active tab, the driver replaces it in the same browser context. The
driver tries to load the old URL only for HTTP and HTTPS. Otherwise the replacement starts blank.
You can lose unsaved input even when the browser keeps your login cookie. Closing the tab can leave
a submitted change in place. See
[deadlines and cancellation](../architecture/deadlines-and-cancellation.md#confirmation-from-driver-services).

1. Check the active page with `browser tabs`.
2. If the replacement is blank or the reload failed, open the app again with `browser goto`.
3. Before repeating a write, check whether the app applied the change.

If the driver could not close or replace the tab and refuses further commands, start a new run. A
restart discards the browser's tabs and session. On a launch target, the app restarts too.

1. Run `up --restart` on a launch target or `attach --restart` on an attach target.
2. Open the app again and check its state before repeating the interrupted action.
