# Secret handling

Wringer scrubs known secrets from command output, selected run log fields and report text. The command and the run supervisor keep separate sets of known values and share saved secrets for a run through a private file. Wringer checks endpoints, feature names and revision inputs for secrets before accepting them.

A declared secret is a value you name in the registry or a driver reports as secret from its configuration. Wringer collects secrets by convention and while a driver runs.

See [Verification records](./verification-records.md) for how wringer uses the feature name and deployed revision in a verdict. See [Publishing](./publishing.md) for how wringer checks evidence identity and updates the pull request description.

## The run's secrets file

```mermaid
flowchart LR
    Start["Starting command"] -->|Declared values from env source| File["Run's secrets file"]
    Supervisor["Run supervisor"] -->|Launch environment secrets| File
    File -->|Before run log appends| Supervisor
    File -->|When reading the run| Later["Later command"]
    Later -->|Saved driver secrets| File
```

Commands and the supervisor collect environment secrets and any secrets the uploader reports before an upload. Wringer can collect an environment value by name even if you did not declare the name in the registry. A command adds secrets from driver configuration, including URL passwords, and values a driver reports at runtime. It adds both before waiting for the file writes so it can scrub its own output immediately. Dispatch checks those writes once the action's promise settles and reports a failed write because later commands could miss the value. The supervisor reloads the file before appending to the run log so it can scrub values that commands learn after startup.

If you supply an `env` source in the wrapper and name secrets in the registry, `up` or `attach` reads the source once per new run and saves the declared values before starting the supervisor. Keep an empty file when the source supplies no values, so readers can tell an empty result from a lost file. With this setup, if the file is missing or unreadable, the supervisor fails at startup with `environment`. Commands that require the file for a live run fail with the same error. You can use `down` without a readable secrets file, so you can stop a run even if the file is missing. If the source throws or returns the wrong shape, the starter reports `environment` and omits the source's error text because that text can hold secrets wringer has yet to learn. If the command's deadline passes during the read, the starter reports `timeout`.

Wringer requests mode `0600` when creating the file because it holds original values. Readers skip malformed records so a torn line does not hide the records they can read. Keep the file when reusing a run. Wringer removes the file when a stop clears the run pointer or a new run replaces a recorded run. Under the run lock, wringer skips writes to runs recorded as ended or crashed.

## Output

Scrub while the text is whole. Wringer matches known values in forms such as JSON escapes, URL encodings, Base64 prefixes and Bash traces. It joins overlapping matches so it can mask both matches in full. It masks user-and-password URL syntax even without a known value. The secret set refuses short declared values with `usage`, skips the shortest collected values and matches the remaining short values at token boundaries to avoid masking parts of ordinary words.

Scrub command results, streamed events, command diagnostics and verdict claims as you write them. Wringer uses environment secrets to scrub parse failures because they happen before dispatch. Dispatch scrubs nested keys and values before applying the inline size cap, so data sent to disk also passes through the scrubber. It resolves `--get` against scrubbed data. Wringer scrubs selected fields in the run and late-failure logs on append. It writes the launched app's output to the app log without scrubbing.

Collect a value before it can appear in output. The HTTP driver redacts by structure and registers request secrets before sending, so the scrubber can catch them in transport errors. It refuses credentials in a request URL before sending. The terminal driver registers the value before typing it with `--secret-env`. The MCP service scrubs messages when converting caught errors and returns learned secrets with successful replies so the command can scrub its output and share the values with later commands.

Scrub the whole text evidence file before writing it, so you can catch matches that span chunks. The writer refuses invalid UTF-8 bytes under a text name and strings under an image or video name. Screenshots keep their original bytes and can show a secret. A browser archive written as text still counts as opaque for upload because it can contain unknown cookies and headers.

`publish` loads available secrets from the runs in the report to catch secrets wringer learned after writing the data. If a text file passes the other upload checks, `publish` refuses it when it finds a match for a known secret. It checks upload candidates again before sending them. The uploader uses a hash-based name when the original name holds a known secret. Scrub report text before escaping it. Check both the rendered report and the full description before writing because the author's text can hold a secret too.

## Values that must survive unchanged

Check values when wringer accepts them for later use. If you scrub only the result, the original value stays in state.

- Before writing `launch-ready`, the supervisor refuses an endpoint with URL credentials or a match for a secret declared in the supervisor's set, because later drivers use the stored address. The supervisor checks for a URL username or password independently of the secret set.
- `up` and `attach` refuse a registry feature name that matches a declared or collected secret known to the starter, including one learned from the `env` source. Later commands match verdicts by the original feature name. In the error, you get the feature's position and the secret's name. Wringer omits the secret's value.
- If an attach target's `revision` matches a known declared or collected secret, wringer rejects the value before it can reach Git. The caller warns and continues without that revision, so the rejected value never becomes the stored revision.
