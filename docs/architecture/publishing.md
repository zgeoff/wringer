# Publishing

`publish` writes the agent's verification report into a marked block of the pull request description. Wringer owns that block, and the rest of the description sets its initial budget. To fit the report, Wringer cuts supporting detail and keeps the rendered claims whole. Wringer plans links before each upload pass and checks the bytes it sends against the recorded evidence identity.

```mermaid
flowchart LR
    records["Verdicts and evidence records"] --> plan["Report plan"]
    description["Pull request description"] --> plan
    plan --> upload["Evidence upload and link reuse"]
    upload --> block["Report block"]
    description --> block
    block --> github["GitHub"]
```

On a branch, Wringer takes each feature's latest verdict (the agent's claim about what it checked) from the worktree's records for that branch. Publishing needs a recorded verdict and can run after the agent stops the run. Use `--pr` to select an open pull request.

## The report block

Wringer replaces the block between `<!-- wringer:report -->` and `<!-- /wringer:report -->` in place, even if someone moved it out of the `Verification` section. Without a block, Wringer inserts one at the end of the first `## Verification` section or appends that section. Ignore markers inside top-level fenced code. Refuse incomplete, repeated or reversed markers outside those code fences, or insertions inside an unclosed top-level code fence. Escape claims so the agent's words cannot add markers or open a code fence in the generated block.

GitHub receives the whole description. Wringer reads it again after uploads so edits that arrived during the upload can survive. An unchanged block needs no write. On read-back, Wringer fails if it cannot confirm the expected block. The write is unconditional, so an edit between the last read and the write can still be lost. Leave a conflicting block in place on read-back failure.

## Room for the report

Budget the marked block against the whole description. Wringer measures the text outside the block using the same placement rules as the writer, so a new heading and blank lines take room too. The budget leaves a margin below GitHub's 65,536 UTF-16 code unit limit. Check the assembled description as well, because inserting the block with CRLF line endings can make it larger than the plan.

The plan keeps the claims and warnings whole. It drops command data first, then folds long command tables, shortens evidence lists and leaves out tables as needed. If the report still cannot fit, Wringer reports the space it needs. Plan with the uploader's maximum link length and check it against normalized, HTML-escaped URLs before accepting links. When the upload check leaves a planned file local, Wringer replans and can pick up evidence the earlier plan left out. The final plan can shrink to fit fresh edits. It keeps the original budget as its ceiling so a shorter description cannot bring in files the upload plan skipped.

## Evidence identity

The evidence writer records a worktree-relative path, the SHA-256 of the stored bytes and whether to read them as text at upload time. Hash text after redaction so the record describes what is on disk. For an existing file, the writer requires a regular file that resolves inside its evidence directory and records accepted files as opaque. Older records without a text or opaque setting read as opaque.

Wringer checks the path and hash when planning the report and repeats both checks for files the plan will link, even when reusing a link. The path must name a regular file and resolve inside a run's feature evidence directory before Wringer reads it. A symlink at the file path fails the regular-file check. Files the checks flag as missing, unsafe or changed stay local. For a new upload, hash the bytes from the final read and send those same bytes. If their hash differs from the record, stop the upload even if the earlier checks passed.

The verdict's target and the current target of that name both have to allow uploads. `--no-upload` keeps evidence local, and `--dry-run` returns the block without sending files or writing the description. If the upload check finds a known secret in eligible text, Wringer fails the call before sending any file from that check. Before a description write, Wringer checks the entire body, including the author's text.

Wringer keys reusable links by the uploader's first host, hash and normalized extension and records accepted links as they arrive. Keep that record independent of the description write. A later upload or write can fail after the host has received files, and a retry can reuse valid links without sending those files again.
