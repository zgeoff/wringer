# PR report

This doc uses the words the [terms](../reference/terms.md) page defines: registry, target, command,
feature, run, verdict, warning, evidence and report.

`bun verify publish` writes a PR's report into the PR description and uploads the report's evidence.
The report holds one folded block for each feature that has a verdict on the branch, and the block
shows the feature's latest verdict. The blocks follow the order of the registry's features, with a
feature the registry no longer lists after them. A branch with no verdict has no report, and
`publish` fails with `check-failed`.

Each block holds these parts:

- a summary line: a tick or a warning sign, the feature, the commit the verdict was recorded at, how
  many commands ran and how long they took, and the target, with the commit its deployment ran when
  the verdict holds one;
- the agent's words in a quote block: what it checked, and what it could not reach;
- each warning that `done` stored;
- the command table, with one row per command and its evidence: a link for each uploaded file, or
  the name and size of each file that stayed local.

The summary line carries a tick only when the verdict has `checked` text and no warning. It says how
far the verdict's commit is behind the head: a count of commits, or "before a rebase" when the head
no longer holds that commit. It adds "with uncommitted changes" when the worktree had them at
`done`.

`report` and `publish` pick the verdicts by the name of the current branch, so a verdict recorded on
another branch never shows. They pick by name because a branch keeps its name through a rebase, and
a commit's ancestry breaks there. On a detached head they pick the verdicts recorded on a detached
head. When a feature has several verdicts on the branch, they pick the latest. `publish` is the only
command that writes to the PR or uploads a file. An agent runs `bun verify report --human` to read
the report. `report` never changes a verdict. With `--human` it prints the report whole and writes
no payload file, whatever the report's size, so the agent reads it to the end.

```mermaid
flowchart LR
  publish[bun verify publish] -->|"reads the description"| host[GitHub PR]
  publish --> planner[size planner]
  planner -->|"planned files"| uploader[registry's upload function]
  uploader --> record[(link record)]
  planner --> renderer[renderer]
  renderer -->|"writes, then reads back"| host
```

Every file passes the upload guard before it leaves the machine, as [Redaction](./redaction.md)
describes.

## The report in the description

The report sits between two HTML comments, `<!-- wringer:report -->` and `<!-- /wringer:report -->`.
`publish` puts the report where it already sits, and then changes only the bytes between the
markers, so the author's own text survives every publish. With no report yet, it inserts the report
at the end of the `## Verification` section, or appends a new `## Verification` heading and the
report to the end of the description. It deletes no byte of the author's text in either case.
`publish` skips a marker or a heading inside a fenced code block, because that is the author's text.
It fails, and writes nothing, when the description holds two reports or a marker without its
partner, because then it can't tell which report is its own. The report takes the description's line
ending. When the description already holds the same report, `publish` leaves it untouched. `publish`
replaces everything between the markers, a data comment of an older report included.

GitHub's API updates a PR description with no version check, so `publish` guards against another
writer with reads:

1. It reads the description and plans the report.
2. It uploads the files that the plan includes.
3. It reads the description again, and plans the report again against that read.
4. It writes the description, unless it already holds the same report.
5. It reads the description once more. When the report there differs from the one it wrote, another
   writer replaced it, and `publish` fails and tells the agent to run it again.

An edit that lands between steps 3 and 4 is lost. That window is one request long.

`publish` calls GitHub's REST API with `GITHUB_TOKEN`, or the token of `gh auth login` when that
variable is unset. It picks each error and its hint from the HTTP status code, such as a hint to set
a valid token on a 401, and never puts the token or a response body into an error.

## Size

The planner fits the report into its budget: `maxDescriptionChars`, the length that GitHub allows,
less the author's text and a margin of `marginChars`. `resolveSpanBudget` in `@wringer/core` holds
both. The planner never cuts a summary line, the agent's words or a warning, and cuts only the
tables. Step data is the data a command returned, which the command table shows as JSON. The planner
measures every table, row and cell once, then makes these cuts in this order, one item at a time,
until the report fits its budget:

1. It drops the step data of every row at once, shows a dash in each Data cell, and adds a note
   above the blocks that says so. It skips this cut when no row has step data, or when the note is
   longer than the data it saves.
2. It cuts each command table of `collapseFromRows` rows or more to its first and last
   `keptEdgeRows` rows.
3. It cuts each Evidence cell of `shortenFromFiles` files or more to `keptFiles` files, and keeps
   images before other files.
4. It replaces each verdict's command table with a line that says the table is left out.

`reportCutLimits` in `@wringer/core` holds the four limits. The order is the same for every budget,
so a smaller budget only adds cuts.

The planner counts each evidence link at the uploader's `maxURLLength`, so it can plan before any
link exists. `publish` uploads only the files in its first plan, so a file that the first plan's
cuts drop never uploads. The second plan, after the second read, uses the smaller of the two
budgets, so it never links a file that the first plan left out and that never uploaded. When the
second budget is smaller, its extra cuts can drop a file that already uploaded, and that file stays
on the host with no link in the report.

The renderer builds the report from the planned parts, so the report it writes is never longer than
the plan. When the summary lines, the agent's words and the warnings still don't fit, `publish`
fails, and gives the length the report needs and the length the description has room for.
`bun verify report --human` prints the whole report, with no cut, to the terminal, and never fails
on size.

## Rendering

Every table is HTML, so one escaping rule covers every cell, and a cell can hold a code block. The
renderer first scrubs each value with the secrets the verdict's run recorded, then escapes its HTML
and collapses its whitespace. It also removes each backtick, `<` and `>` from the command in a
Command cell, which shows the command in a code span. Step data shows as JSON in a code block. The
renderer writes each `<`, `>` and backtick in the JSON as a JSON escape, so the data can't close its
code block, its cell or the report. It replaces the value of each key whose name looks like a
credential, such as `token`, `secret` or `cookie`, with `"[redacted]"`.

The agent's words are text from outside the report, so the renderer scrubs them, and writes each
character that HTML or Markdown reads as markup, `@` and `#` included, as an HTML entity. It keeps
the line breaks and the blank lines of a claim, and starts each line with the quote mark, so the
claim stays one quote block. A claim that holds a report marker, a tag, a mention or a list
therefore shows as plain text, and can't close the block or the report. A warning's text goes on one
line.

A verdict's evidence uploads when all of these hold:

- the agent didn't pass `--no-upload` to `publish`;
- the verdict's target set `evidence: 'upload'` when `done` recorded the verdict;
- the target still sets `evidence: 'upload'` in the registry when `publish` runs.

The renderer shows step data only for a verdict whose evidence uploads. For a verdict whose evidence
stays local, it lists each file's name and size, and adds one note with the reason the files stayed
local.

## Upload

The registry's `upload` function sends one file to the file host that the repo chose, such as an
object store, and returns the file's link. It also declares `linkHosts`, the hosts its links may
use, and `maxURLLength`. `createHostUploader` in `@wringer/core` builds one for a file host that
takes a bearer token. It reads the host's URL and token from `WRINGER_UPLOAD_URL` and
`WRINGER_UPLOAD_TOKEN`, or from the variables the registry names. When no target in the registry
uploads, `publish` keeps the files local and says so in its `data.warning`, unless the agent passed
`--no-upload`. `@wringer/core` does everything around the upload call:

- It reads each file again just before the upload, and refuses one whose SHA-256 differs from the
  hash the evidence writer stored, so the bytes that leave are the bytes that were checked.
- It checks every link that `upload` returns. The link must use `https`, sit on a host in
  `linkHosts`, and be no longer than `maxURLLength`.
- It fails `publish` before the write on a bad link or a failed upload, so the description stays as
  it was.

`@wringer/core` keeps each link in a link record in `.wringer/`, under a file lock. It reuses a link
while the link has at least `minimumLeftMs` of life left, so a second `publish` uploads only what
changed. It trusts only that local record, never a link in the description, because anyone who can
edit the description could plant one there. A link that uploaded before a failure stays in the
record, so a retry reuses it. wringer never deletes a link from the file host, and the host expires
each link.

## Known limits

- A branch name used a second time, in a checkout that still holds the `.wringer/` folder of its
  first use, shows the first use's verdict of each feature that has no verdict from the second use.
  The summary line of such a verdict gives its distance from the head, or "before a rebase".
- The planner counts UTF-16 code units, which may differ from what GitHub counts toward its limit.
  `marginChars` covers the difference.
- The renderer puts a blank line around each code block in a table cell, in case a GitHub client
  needs it to render the block.
