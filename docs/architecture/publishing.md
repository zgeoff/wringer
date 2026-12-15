# Publishing

`publish` writes the agent's verification report into a marked block of the pull request
description. Wringer owns that block and uses the rest of the description to set the block's initial
budget. Wringer cuts supporting detail to fit the report while keeping the rendered claims whole.
Wringer plans links before each upload pass and checks the bytes it sends against the recorded
evidence identity.

```mermaid
flowchart LR
    records["Verdicts and evidence records"] --> plan["Report plan"]
    description["Pull request description"] --> plan
    plan --> upload["Evidence upload and link reuse"]
    upload --> block["Report block"]
    description --> block
    block --> github["GitHub"]
```

Wringer uses the latest verdict for each feature in the worktree's records for the branch. A verdict
is the agent's claim about what it checked. The agent needs a recorded verdict to publish and can
publish even after stopping the run. Use `--pr` to select an open pull request.

See [Verification records](./verification-records.md) for how Wringer records and selects verdicts,
and [Secret handling](./secret-handling.md) for how Wringer collects and scrubs secrets.

## The report block

Wringer replaces the block between `<!-- wringer:report -->` and `<!-- /wringer:report -->` in
place, even if someone moved it out of the `Verification` section. If the description has no block,
Wringer inserts one at the end of the first `## Verification` section. If the description has no
such section, Wringer appends it. Ignore markers inside top-level fenced code. Refuse incomplete,
repeated or reversed markers outside those code fences, or insertions inside an unclosed top-level
code fence. Escape claims so the agent's words cannot add markers or open a code fence in the
generated block.

GitHub receives the whole description. Wringer rereads the description after uploads to pick up
edits made during the upload. An unchanged block needs no write. Wringer fails if it cannot confirm
the expected block when it reads the description back. The write is unconditional, so an edit
between the last read and the write can still be lost. Leave any conflicting block in place if
read-back fails.

## Room for the report

Budget the marked block against the whole description. Use the same placement rules when measuring
the text outside the block and when inserting the block. Count the space for a new heading and blank
lines. Leave a margin below GitHub's 65,536 UTF-16 code unit limit. Check the assembled description
as well, because inserting the block with CRLF line endings can make it larger than the plan.

Keep claims and warnings whole. Drop command data first, then fold long command tables, shorten
evidence lists and leave out tables as needed. If the report still cannot fit, Wringer reports the
space it needs. Plan with the uploader's maximum link length. Before accepting a link, normalize and
HTML-escape its URL and check the result against that limit. If a file Wringer planned to upload
stays local after the upload check, Wringer plans the report again and can include evidence the
earlier plan left out. Shrink the final plan if recent edits leave less room. Keep the original
budget as the limit so a shorter description cannot bring in files the upload plan skipped.

## Evidence identity

The evidence writer records a worktree-relative path, the SHA-256 of the stored bytes and whether to
read them as text at upload time. Hash text after redaction so the record describes what is on disk.
Accept an existing file only if it is a regular file and resolves inside its evidence directory.
Record accepted files as opaque. Treat older records as opaque if they lack a text or opaque
setting.

Wringer checks the path and hash when planning the report and repeats both checks for files the plan
will link, even when reusing a link. The path must name a regular file and resolve inside a run's
feature evidence directory before Wringer reads it. A symlink at the file path fails the
regular-file check. Files the checks flag as missing, unsafe or changed stay local. For a new
upload, hash the bytes from the final read and send those same bytes. If their hash differs from the
record, stop the upload even if the earlier checks passed.

Allow uploads only if both the target in the verdict and the current target with the same name allow
them. `--no-upload` keeps evidence local, and `--dry-run` returns the block without sending files or
writing the description. If the upload check finds a known secret in eligible text, Wringer fails
the call before sending any file from that check. Before a description write, Wringer checks the
entire body, including the author's text.

Wringer uses the uploader's first host, the hash and the normalized extension as the key for
reusable links. It records accepted links as they arrive. Keep that record independent of the
description write. A later upload or write can fail after the host has received files, and a retry
can reuse valid links without sending those files again.
