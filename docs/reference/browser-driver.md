# The browser driver

For registry setup, see the [browser package README](../../packages/browser/README.md). After a
command changes tabs, snapshot the active tab before using a ref. After a deadline interrupts an
action, check what changed in the app before retrying.

## Read-only targets

In the CLI, prefer a role and name for a control the grant covers. Use a ref for a granted call only
through the action client because the CLI checks the grant before the browser can look up a snapshot
ref. If a popup opens on another origin, the driver can refuse to act on a control there because
grants apply only on configured endpoint origins. See
[target access](../architecture/target-access.md#driver-calls).

## Snapshots and refs

Use a ref for a one-off action on the page you just inspected. When a repo action drives the same
control across runs, use a stable role and name so the action does not depend on snapshot numbering.
Run `browser click --help` for locators and `browser snapshot --help` for wait options.

## Tabs

After a click or key press, check `openedTab` and `closedTab` in the result. If a new tab stays
open, the driver switches to it. If the active tab closes instead, the driver returns to the tab
that opened it, if that tab is known and still open. Otherwise, the driver picks a neighboring tab.
If no tabs remain, the driver opens a blank tab.

1. After a tab opens or closes, run `browser tabs` before using an index from an earlier listing.
2. To switch to a different tab, run `browser tab <index>`.
3. Take a fresh snapshot before using a ref on the active tab.

## Downloads

When a click or key press starts a download, look for `download.url` and `download.fileName` in the
result. If a blank tab opened for the download, the driver closes it. The driver discards the file.
To retrieve the file, fetch the URL separately with any credentials the download requires.

## Recover after a timeout

When cancellation closes the active tab, the driver replaces it in the same browser context. The
driver tries to load the old URL if it uses HTTP or HTTPS. For other URLs, the replacement starts
blank. You can lose unsaved input even when the browser keeps your login cookie. The app may keep a
change submitted before the tab closed. See
[deadlines and cancellation](../architecture/deadlines-and-cancellation.md#confirmation-from-driver-services).

1. Check the active page with `browser tabs`.
2. If the replacement is blank or the reload failed, open the app again with `browser goto`.
3. Before repeating a write, check whether the app applied the change.

If the driver could not close or replace the tab and refuses further commands, start a new run. When
you restart, you lose the browser's tabs and session. On a launch target, the app restarts too.

1. Run `up --restart` on a launch target or `attach --restart` on an attach target.
2. Open the app again and check its state before repeating the interrupted action.
