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

You can publish after stopping the run. Use `--pr` to select an open pull request. Read how wringer
[records verdicts and covered commands](./verification-records.md) and
[scrubs evidence](./secret-handling.md#output).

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
between the last read and the write can still be lost. Leave a conflicting block in place if
read-back fails.

## Room for the report

Budget the marked block against the whole description. Use the same placement rules when measuring
the text outside the block and when inserting the block. Count the space for a new heading and blank
lines. Leave a margin below GitHub's description limit. Check the assembled description because
inserting the block with CRLF line endings can make the description larger than planned.

Keep claims and warnings whole. Drop command data first, then fold long command tables, shorten
evidence lists and leave out tables as needed. If the report still cannot fit, Wringer reports the
space it needs. Accept HTTP or HTTPS links only from hosts the uploader lists. Budget for links
using the uploader's length limit. Normalize and HTML-escape each URL before checking its length.
If the upload check leaves a file local, Wringer plans the report again and can use the space for
other evidence. Shrink the final plan if an edit leaves less room. If an edit frees up room, keep
the original budget so the final plan leaves out files the upload plan skipped.

## Evidence identity

The evidence writer records a worktree-relative path, the SHA-256 of the stored bytes and whether to
read them as text at upload time. Hash text after scrubbing secrets so the hash matches the bytes
on disk. When accepting an existing file, require a regular file that resolves inside its evidence
directory.
Record accepted files as opaque. Treat older records as opaque if they lack a text or opaque
setting.

Wringer checks the path and hash when planning the report and repeats both checks for files the plan
will link, even when reusing a link. The path must name a regular file and resolve inside a run's
feature evidence directory before Wringer reads it. A symlink at the file path fails the
regular-file check. Files the checks flag as missing, unsafe or changed stay local. For a new
upload, hash the bytes from the final read and send those same bytes. If their hash differs from the
record, stop the upload even if the earlier checks passed.

Upload evidence only from commands recovered from the verdict's run log. Both the recorded and
current target policies must allow the upload. Use `--no-upload` to keep evidence local. Use
`--dry-run` to get the block without sending files or writing the description. If Wringer finds a
known secret in text eligible for upload, it fails the call before sending any file from that check.
Wringer checks the entire description, including the author's text, before writing it.

Wringer uses the uploader's first host, the hash and the normalized extension as the key for
reusable links. Reuse a valid link only if it never expires or has enough time left. Record each
accepted link as soon as the uploader returns it so you can reuse it on a retry if a later upload
or description write fails.
