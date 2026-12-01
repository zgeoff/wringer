# Check flags

Read this page when you write a step of a journey, or run a verify command by hand, and need the
step to check a value. Put a flag on the command that makes the command fail when the check fails,
or test a value that `--get` prints with bash. The
[error codes](../../packages/core/README.md#error-codes) table lists the exit code of each error,
and the [terms](./terms.md) page defines run, doctor and evidence.

```bash
ID=$(bun verify db query "select short_id from notes" --get 'rows[0].short_id')
bun verify action script-reply --text 'Done.' --expect-data '{"replies":1}'
bun verify judge 'The body is folded.'
```

## `--get`

Every command takes `--get <path>`. The path joins keys with dots, and a key may end in an index,
such as `rows[0].short_id`. A key is `[A-Za-z_][A-Za-z0-9_]*`, and an index is a whole number
from 0. A path that fails to parse is a usage error.

- The CLI prints the value at the path and a newline on stdout. It prints a string as it is, a
  number or a boolean as its text, and any other value as its JSON.
- The CLI prints the envelope, and any events, on stderr.
- When the command fails, the CLI prints nothing on stdout and exits with the command's code.
- When the path holds no value, the command fails with `check-failed`, and stdout stays empty.
- The CLI reads the value before the 32 KiB data cap, so a value of a large result still prints.

## `--expect-data`

Every command takes `--expect-data <json>`. After the command passes, the CLI fails it with
`check-failed` unless its `data` matches the JSON. Text that is not JSON is a usage error, and the
command never runs.

- An object matches when each of its keys matches the same key of the data. The data may hold more
  keys.
- An array matches an array of the same length whose elements match in order.
- Any other value matches an equal value of the same JSON type, so `1` never matches `"1"`.

The error lists each path that differs, such as `rows[1].private: expected 1, got 0`, and nothing
that matched. An array of the wrong length names both lengths. The failed envelope keeps the
command's `data`, so you can read the actual values.

## `judge`

`judge <text>` names something for the agent to judge by eye, such as a screenshot. Its `data` holds
the text and the evidence of the last envelope in the run's log that kept evidence, or no evidence
when none did. It needs a run but no doctor pass, it reads only the run's log, and `done` never
counts it as a command that drove the feature, as
[Recording a verdict](../architecture/verdicts.md#recording-a-verdict) describes.

## Waits

| Flag                                  | Command            | Waits until                                       |
| ------------------------------------- | ------------------ | ------------------------------------------------- |
| `--until-text <text>`, repeatable     | `browser snapshot` | the page shows each text                          |
| `--until-no-text <text>`, repeatable  | `browser snapshot` | the page shows none of the texts                  |
| `--until-url <text>`                  | `browser snapshot` | the page's URL holds the text                     |
| `--wait-ms <n>`, with `--expect-data` | `db query`         | the result matches, running the read every 500 ms |
| `--text <text>` or `--regex <regex>`  | `terminal wait`    | the screen shows a match                          |

Each wait fails with `check-failed` when its time runs out, and keeps the last snapshot, result or
screen. `browser snapshot --wait-ms <n>` waits that long for its `--until-*` flags, in place of the
`actionTimeoutMs` that the registry gives the browser driver. A wait always ends 2 s before the
command's deadline, which the global `--timeout-ms` sets. Each driver's README in `packages/` gives
its commands' other flags. `terminal wait` puts the matched text in `match.text`, so
`--get match.text` prints it.

## `browser reset`

`bun verify browser reset` closes every tab and opens one blank tab in a new browser context, with
no cookies or storage, as `up` leaves the browser. It keeps the browser process, and it is a write,
so a read-only target refuses it. A repo command calls `ctx.drivers.browser.reset()` to start a
shared step, such as a sign-in, from a clean browser.
