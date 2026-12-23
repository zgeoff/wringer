# Secret handling

Wringer scrubs known secrets from command output, selected run log fields and report text. The
command and the run supervisor keep separate sets of known values and share saved secrets for a run
through a private file. Wringer checks feature names and revisions for known secrets. Wringer checks
endpoints for URL credentials and declared secrets.

A declared secret is a value you name in the registry or a driver reports as secret from its
configuration. Wringer collects secrets by convention and while a driver runs.

See [Verification records](./verification-records.md) for how wringer uses the feature name and
deployed revision in a verdict. See [Publishing](./publishing.md) for how wringer checks evidence
identity and updates the pull request description.

## The run's secrets file

```mermaid
flowchart LR
    Start["Starting command"] -->|Declared values from env source| File["Run's secrets file"]
    Supervisor["Run supervisor"] -->|Launch environment secrets| File
    File -->|Before run log appends| Supervisor
    File -->|When reading the run| Later["Later command"]
    Later -->|Saved driver secrets| File
```

The CLI collects environment and uploader secrets when it reads command context. The supervisor
collects them at startup. Wringer can collect an undeclared environment value by name. Add secrets
from driver configuration, including URL passwords, and secrets the driver reports at runtime to the
command's known values before waiting for file writes. The command can then scrub its output
immediately. Once the action's promise settles, dispatch checks the writes and reports a failed
write because later commands could miss the value. The supervisor reloads the file before appending
to the run log so it can scrub values that commands learn after startup.

If you supply an `env` source in the wrapper and name secrets in the registry, `up` or `attach`
reads the source once per new run and saves the declared values before starting the supervisor.
Wringer creates the file even when the source supplies no values, so readers can tell an empty
result from a missing file. If the supervisor needs the file and cannot read it at startup, it fails
with `environment`. Commands that need the file for a live run fail with the same error. You can use
`down` or `detach` when the file is missing. If the source throws or returns data in the wrong
format, `up` or `attach` reports `environment` and omits the source's error text because it can hold
secrets wringer has yet to learn. If the command's deadline passes during the read, `up` or `attach`
reports `timeout`.

Wringer requests owner-only permissions when creating the file because the file holds the original
values. Windows ignores that request, so there each start limits the state folder to your account,
`SYSTEM` and administrators. Skip malformed records when reading the file so you can still read the
rest. Keep the file when reusing a run. After clearing or replacing the run pointer, wringer tries
to remove the old run's secrets file. Under the run lock, wringer skips writes to runs recorded as
ended or crashed.

## Output

Scrub while the text is whole. Wringer matches known values in forms such as JSON escapes, URL
encodings, Base64 prefixes and Bash traces. It joins overlapping matches so it can mask both matches
in full. It masks the user and password in a URL even without a known value. The secret set refuses
short declared values with `usage`, skips the shortest collected values and matches the remaining
short values at token boundaries to avoid masking parts of ordinary words.

Scrub command results, streamed events, command diagnostics and verdict claims as you write them.
Wringer uses environment secrets to scrub parse failures because they happen before dispatch.
Dispatch scrubs nested keys and values before applying the inline size cap, so data sent to disk
also passes through the scrubber. It resolves `--get` against scrubbed data. Wringer scrubs selected
fields in the run and late-failure logs on append. It writes the launched app's output to the app
log without scrubbing.

Collect a value before it can appear in output. The HTTP driver redacts by structure and registers
request secrets before sending, so the scrubber can catch them in transport errors. Unless the
cookie or header is named for a secret, the driver redacts an ordinary word or a short number, such
as a `theme` cookie's `dark`, only in the header that holds it. Registering such a value would mask
it in everything the app says. The HTTP driver refuses credentials in a request URL before sending.
The terminal driver registers the value before typing it with `--secret-env`. The MCP service scrubs
messages when converting caught errors and returns learned secrets with successful replies so the
command can scrub its output and share the values with later commands.

Scrub the whole text evidence file before writing it, so you can catch matches that span chunks. The
writer refuses invalid UTF-8 bytes under a text name and strings under an image or video name.
Screenshots keep their original bytes and can show a secret. A browser archive written as text still
counts as opaque for upload because it can contain unknown cookies and headers.

`publish` loads available secrets from the runs in the report to catch secrets wringer learned after
writing the data. The uploader uses a hash-based name when the original name contains a known
secret. Scrub report text before escaping it. See
[what wringer checks before uploading evidence or writing the description](./publishing.md#evidence-identity).

## Values that must survive unchanged

Check values when wringer accepts them for later use. If you scrub only the result, the original
value stays in state.

- Before writing `launch-ready`, the supervisor refuses an endpoint with URL credentials or a match
  for a secret declared in the supervisor's set, because later drivers use the stored address. The
  supervisor checks for a URL username or password independently of the secret set.
- `up` and `attach` refuse a registry feature name that matches a declared or collected secret known
  to the starter, including one learned from the `env` source. Later commands match verdicts by the
  original feature name. In the error, you get the feature's position and the secret's name. Wringer
  omits the secret's value.
- When a driver learns a value that is part of a registry, target, feature or command name, wringer
  skips it. Later commands find verdicts and evidence by those names.
- Wringer scrubs the name of an evidence file before writing the file, and refuses an existing file
  whose name holds a known secret. The envelope keeps the file name as it is. If a folder in the
  path holds a known secret, the envelope masks that secret, and the path no longer opens the file.
- If an attach target's `revision` matches a known declared or collected secret, wringer rejects the
  value before it can reach Git. The caller warns and continues without that revision, so the
  rejected value never becomes the stored revision.
