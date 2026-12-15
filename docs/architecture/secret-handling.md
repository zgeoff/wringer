# Secret handling

Wringer scrubs known secrets from command output, selected run log fields and report text. The command and the run supervisor keep separate sets of known values and share saved secrets for a run through a private file. Wringer checks endpoints, feature names and revision inputs for secrets before accepting them.

A declared secret is a value named by the registry or reported as secret by a driver from its configuration. Wringer collects secrets by convention and while a driver runs.

[Verification records](./verification-records.md) explains how wringer uses the feature name and deployed revision in a verdict. [Publishing](./publishing.md) explains how wringer checks evidence identity and updates the pull request description.

## The run's secrets file

```mermaid
flowchart LR
    Start["Starting command"] -->|Declared values from env source| File["Run's secrets file"]
    Supervisor["Run supervisor"] -->|Launch environment secrets| File
    File -->|Before run log appends| Supervisor
    File -->|When reading the run| Later["Later command"]
    Later -->|Saved driver secrets| File
```

Commands and the supervisor collect environment secrets and take any secrets the uploader reports before an upload. Wringer can collect an environment value by its name even when the registry leaves it undeclared. A command adds secrets from driver configuration, including URL passwords, and adds values a driver reports at runtime before waiting for the file writes. That way the command can scrub its own output immediately. Dispatch checks those writes once the action's promise settles and reports a failed write because later commands could miss the value. The supervisor reloads the file before appending to the run log so it can scrub values that commands learn after startup.

If the wrapper supplies an `env` source and the registry names secrets, `up` or `attach` reads the source once per new run and saves the declared values before starting the supervisor. Keep an empty file when the source supplies no values, so readers can tell an empty result from a lost file. In this mode the supervisor at startup and commands that require the file for a live run fail with `environment` if the file is missing or unreadable. The required-file check exempts `down` so the agent can stop a run whose file is missing. If the source throws or returns the wrong shape, the starter reports `environment` without quoting source error text, which can hold secrets wringer has yet to learn. If the command's deadline passes during the read, the starter reports `timeout`.

Wringer requests mode `0600` when creating the file because it holds original values. Readers skip malformed records so a torn line does not hide the records they can read. Keep the file when reusing a run. Wringer removes the file when a stop clears the run pointer or a new run replaces a recorded run. Under the run lock, wringer skips writes to runs recorded as ended or crashed.

## Output

Scrub while the text is whole. Wringer matches known values in forms such as JSON escapes, URL encodings, Base64 prefixes and Bash traces, and joins overlapping matches so neither edge survives. It masks user-and-password URL syntax even without a known value. The secret set refuses short declared values with `usage`, skips the shortest collected values and matches the remaining short values at token boundaries to avoid masking parts of ordinary words.

Scrub command results, streamed events, command diagnostics and verdict claims at their write boundaries. Parse failures use an environment-based scrub because they happen before dispatch. Dispatch scrubs nested keys and values before applying the inline size cap, so data sent to disk also passes through the scrubber. It resolves `--get` against scrubbed data. Wringer scrubs selected fields in the run and late-failure logs on append. It writes the launched app's output to the app log without scrubbing.

Collect a value before it can appear in output. The HTTP driver redacts by structure and registers request secrets before sending, so the scrubber can catch them in transport errors. It refuses credentials in a request URL before sending. The terminal driver registers the value before typing it with `--secret-env`. The MCP service scrubs messages when converting caught errors and returns learned secrets with successful replies so the command can scrub its output and share the values with later commands.

Scrub a text evidence file as a whole before writing it, so a split across chunks cannot hide a match. The writer refuses invalid UTF-8 bytes under a text name and strings under an image or video name. Screenshots keep their original bytes and can show a secret. A browser archive written as text still counts as opaque for upload because it can contain unknown cookies and headers.

`publish` loads available secrets from the runs in the report so it can catch values learned after the data was written. For uploadable evidence, it refuses known matches in text files that pass the other checks and checks candidates again before sending. The uploader uses a hash-based name when the original name holds a known secret. Scrub report text before escaping it, then check both the rendered report and the full description before writing, since the author's text can hold a secret too.

## Values that must survive unchanged

Check at the point where wringer accepts a value for later use. A scrubbed copy in the result leaves the original in state.

- The supervisor refuses an endpoint with URL credentials or a match for a secret its set marks as declared before writing `launch-ready`, because later drivers use the stored address. The URL check catches a username or password independently of the secret set.
- `up` and `attach` refuse a registry feature name that matches a declared or collected secret known to the starter, including one learned from the `env` source. Later commands match verdicts by the original feature name. The error identifies the feature by its position and names the secret without quoting its value.
- Wringer refuses a value from an attach target's `revision` if it matches a known declared or collected secret before passing it to Git. The caller warns and continues without that revision, so the rejected value reaches neither a Git argument nor the stored revision.
