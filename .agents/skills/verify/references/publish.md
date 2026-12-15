# Publish

`bun verify publish` uploads the evidence of each verdict to a file host, and writes the report into
the description of the branch's open PR. It needs no running app.

1. Check that `CLOUD_FILES_URL` and `CLOUD_FILES_TOKEN_REF` are set. When either is empty, stop and
   report it as a blocker. `CLOUD_FILES_URL` is the file host that takes the evidence files.
   `CLOUD_FILES_TOKEN_REF` is the 1Password `op://` reference to the upload token. Never run
   `op read` on its own: it prints the token.
2. Read the token in a subshell, so it never sits in your shell. Because `&&` joins them, a failed
   `op read` stops the command before `publish` runs:

   ```bash
   (CLOUD_FILES_TOKEN="$(op read "$CLOUD_FILES_TOKEN_REF")" && export CLOUD_FILES_TOKEN && bun verify publish)
   ```

   When `op read` fails, stop and report it as a blocker. Expect: `ok: true`, and `data.action` of
   `created`, `replaced` or `unchanged`.

To write to a PR other than the branch's own, add `--pr <number>`. `publish` fails with
`check-failed` when the branch has no verdict.
