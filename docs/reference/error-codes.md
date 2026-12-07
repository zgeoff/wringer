# Error codes

In JSON mode, every wringer command writes one JSON envelope. A command that passes exits `0`. A
command that fails puts one of these in the envelope's `error.code`, and exits with its exit code:

| Code                 | Exit | Meaning                                                             |
| -------------------- | ---- | ------------------------------------------------------------------- |
| `check-failed`       | 1    | A check or an assertion failed.                                     |
| `usage`              | 2    | The command or its arguments are not valid.                         |
| `read-only`          | 3    | A read-only target refused a write.                                 |
| `not-running`        | 3    | The target has no run in progress.                                  |
| `target-not-allowed` | 3    | The command does not run on this target.                            |
| `environment`        | 4    | A tool, a host or the network failed.                               |
| `internal`           | 4    | wringer failed; the run's log records the error, when a run exists. |
| `timeout`            | 5    | The command ran past its deadline.                                  |

For how the CLI prints the envelope, read [the verify CLI](./verify-cli.md#behaviour). For the words
in the table, such as target and run, read the [terms](./terms.md) page.
