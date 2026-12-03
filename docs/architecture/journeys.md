# Journeys

This doc uses the words the [terms](../reference/terms.md) page defines: registry, target, command,
feature, journey, run, doctor, verdict and evidence.

A feature's journey lives in the `## Journey` section of its file in the repo's verify skill, as
numbered steps with `bash` blocks. `bun verify journey run <feature>` runs those blocks as one bash
script that stops at the first command that fails, and returns one result. The agent judges the
result's screenshots and the end state in one turn, then runs `done`. Each line is a plain shell
line, so an agent can also run a step by hand.
[0002](../decisions/0002-a-journey-is-a-bash-script.md) records why a journey is a bash script, and
[Check flags](../reference/check-flags.md) lists the flags that make a command fail on a wrong
value.

```mermaid
flowchart LR
  file[feature file] -->|"bash blocks"| script[bash script]
  script -->|"each CLI call"| cli[verify CLI]
  cli --> app[the app]
  cli -->|"envelope, tagged with the journey"| log[run log]
  script -->|"first failure, or the end"| runner[journey run]
  log --> runner
  runner -->|"result"| agent[agent judges, then runs done]
```

## The script

- The runner builds the script with one line for each line of the feature file. A line inside a
  `bash` block of `## Journey` keeps its text, without the indent of the block's opening backticks,
  as CommonMark strips it. Every other line is blank, so bash's line number is the file's line
  number.
- Line 1, which is always blank in the file, holds the prelude: `set -eo pipefail`,
  `shopt -s inherit_errexit`, an `ERR` trap that writes the line and the exit code to a stop file,
  and `set -x` with the trace on `BASH_XTRACEFD`, a pipe to the runner.
- The runner reads the trace, stdout and stderr through pipes, scrubs the run's secrets from them,
  in each form bash's trace quotes a value, and only then writes them beside the script and the stop
  file in `runs/<run>/journeys/<journey>/` in the state folder. It never prints the script's output.
- The runner starts bash from the repo root, with stdin closed, in a process group of its own. It
  sets `WRINGER_JOURNEY` to a fresh journey ID and `WRINGER_TARGET` to the run's target, which a
  call with `WRINGER_JOURNEY` set and no `--target` runs on. A `DEBUG` trap keeps
  `WRINGER_JOURNEY_LINE` at the line that runs.
- `journey run` writes a `journey-step` event as each numbered step passes or fails. `--brief`
  leaves the events out. Progress never moves back: a stop on a line before the current step, such
  as in a function an earlier step defined, fails the current step.
- `journeyTimeoutMs` in `build-journey-command.ts` sets the default deadline, and the global
  `--timeout-ms` overrides it. The runner waits on the script's exit and its own deadline together.
  It kills the script's process group a quarter of the time before the outer deadline, at most
  `reserveCapMs`, so it has time to build the result. The stop then has reason `timeout`, and `done`
  reads it as a failure. A command that left the process group can hold the pipes open, so the
  runner stops reading them a second after bash exits, or half that reserve before the deadline when
  that comes first.

## The run log

Each CLI call reads `WRINGER_JOURNEY` and `WRINGER_JOURNEY_LINE` from its environment, and adds them
to its envelope's event in the run log as `journey: {id, line}`. A call run by hand has no tag. A
journey's call that fails before dispatch, such as on a flag the parser rejects, logs its usage
envelope with the tag to the run of the journey's target too, scrubbed with the run's secrets. When
that log write fails, the CLI drops it and still prints the usage envelope. The runner reads the
journey's calls from the run log by its ID, so the script needs no second channel back to the
runner.

`journey run`, `judge`, and the snapshot the runner takes after a stop count as no drive for `done`.
The runner sets `WRINGER_JOURNEY_NO_DRIVE` on the snapshot to the snapshot's own journey ID, and a
call counts as no drive only when the two match. Each CLI call of the script counts as it would if
the agent ran it.

## The result

`journey run` passes when the script exits 0, and fails with `check-failed` when it does not. Both
envelopes hold the same `data`, which `journeyResultSchema` in
`packages/gunshi/src/journey/types.ts` describes:

- `commands`: each CLI call of the journey, with its command, `ok`, duration, error and evidence;
- `judge`: the text, line and evidence of each `judge` call that passed, read from the payload file
  when the call's data went to one, or with a null text and the file's `truncatedPath` when that
  file is gone;
- `stop`: on a failure, the step, the file line, the reason, the shell line as bash ran it, the exit
  code, the failed call's `error` and `data`, and the step's prose; or null;
- `endState`: the text of `## End state`;
- `final`: the evidence of the last page snapshot.

When the run stops on a browser call and the registry has a `browser snapshot` command, the runner
runs it once more, so `final` shows the page as the failure left it. When that snapshot fails,
`final` keeps the evidence of the last snapshot before it.

The runner builds the stop from the `ERR` trap's line, or from the line of a syntax error that bash
names on stderr after the script's own path, or from the trace's last line. The stop takes the last
failed call of the statement that holds that line, such as a pipeline over several lines, and uses
its line, `error` and `data`, so a failed bash test has no error. A pipeline or an `&&` and `||`
list counts as one statement, even when a part of it is a subshell or a group. The shell line is the
traced command on that line that holds the failed call's words. When no call failed in a statement
over several lines, the stop takes the statement's first line and its whole text. The stop reads
`data` from the call's payload file when it went to one, and keeps the file's `truncatedPath`.
`data` over `stopDataCapBytes` becomes the start of its JSON, as a string.

The result always stays under core's `dataCapBytes`, so its `data` is never null. The runner cuts
each long text, such as `stop.shell`, `stop.expect`, a judge item's text or `endState`, to an eighth
of the cap, and ends it with `…[cut]`. When the result is still too long, it cuts `stop.data` first,
then drops the passed entries of `commands` from the first on, then evidence from the end of each
judge item's list, the other `commands`, `endState`, `final` and last `judge`. A judge item that
loses evidence keeps its text and its `truncatedPath`. It never drops `stop`. The runner scrubs the
result with the run's secrets before it cuts anything, so the scrub that dispatch runs on it again
can't push it past the cap.

## done

`done` refuses a verdict with `check-failed` when the feature's last `journey run` on the run, since
the doctor last passed, failed. The message holds the line where the journey stopped and why. The
hint lists the agent's next steps: fix the app or the journey, run `up --restart`, `doctor` and
`journey run` again, or report the feature as not verified. When no `journey run` of the feature ran
since the doctor, `done` checks only for a drive, as [Verdicts and the gate](./verdicts.md)
describes.

`done` reads the journey runs from the newest back, and opens a run's payload file only until it
finds the feature's run. When that payload file is gone, `done` refuses with `check-failed`, with a
hint to run the journey again. `done` checks again under the run's lock as it writes the verdict, so
it still refuses the verdict when a `journey run` of the feature fails in the meantime. For that
check, `done` reads the feature from the call and its context, so the check holds when the verdict
went to a payload file.

## Lint

`lint` builds each journey's script as the runner does, parses it with `unbash`, a bash parser in
JavaScript, and walks the syntax tree. It finds each CLI call as a command node wherever it sits: in
`$(…)`, after `||` or `&&`, in a pipeline, a heredoc or a continued line, and behind `builtin`,
`command`, `exec`, `env`, `time` or `nice`. `command -v` and `command -V` run nothing. It fails with
the file and the line on each of these:

- the script fails to parse;
- a CLI call fails the parser or its command's schema, or holds a feature or target the registry
  lacks;
- a CLI call runs `up`, `down`, `attach`, `detach`, `done`, `publish` or `journey`, as the CLI's
  parser resolves its command, or sets the target with `use --target` or the global `--target`;
- `set +e`, `set +o errexit` or `set +o pipefail`, read up to the first word that is not an option,
  which hides a failure;
- `|| true` or `|| :` after a CLI call, with any wrapper, arguments or redirects, which hides the
  call's failure;
- any command on the left of `&&` but a test with `[`, `[[` or `test`, whose failure bash does not
  stop on;
- a `local`, `export`, `declare`, `readonly` or `typeset` line that assigns `$(…)`, quoted or not,
  which hides the command's failure;
- `eval`, or `bash`, `sh`, `dash` or `zsh` with `-c`, `-s` or no script file, which run lines lint
  cannot check. A shell run with only `--version` or `--help` passes, because it runs no lines.

`lint` reads a word that is one quoted expansion, such as `"$ORDER_ID"`, as a valid value of the
flag it fills: 1 for a number, the first choice of an enum, and `null` for `--expect-data`. In any
other word, it reads each expansion as 1, so `"{\"count\":$((N + 1))}"` is checked as the JSON it
holds.
