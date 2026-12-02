# Journey runner

- **Status:** agreed
- **Decision records:** [0002](../decisions/0002-a-journey-is-a-bash-script.md)

This doc uses the words the [terms](../reference/terms.md) page defines: registry, target, command,
action, feature, journey, run, doctor, verdict, evidence and report.

Today an agent runs a feature's journey one `bun verify` command at a time, and reads each result
before it runs the next, so a journey of 40 commands costs about 50 model turns.
`bun verify journey run <feature>` takes the `bash` blocks of the feature's file, in order, and runs
them as one bash script that stops at the first command that fails. Every line of the script is a
plain shell line, so an agent runs it by hand the same way. The agent then judges the screenshots
and the end state in one turn, and runs `done` as before.

The owner approves this design, and then a builder builds it. A host that moves its feature files to
the runner follows [Migration](#migration).

## Shape

```mermaid
flowchart LR
  file[feature file] -->|"bash blocks"| script[bash script]
  script -->|"each bun verify line"| cli[verify CLI]
  cli --> app[the app]
  cli -->|"envelope, tagged"| log[run log]
  script -->|"first failure, or the end"| runner[journey run]
  log --> runner
  runner -->|"result: judge, then done"| agent[agent]
```

## Contracts

### The feature file

A feature file keeps its `## Journey` and `## End state` sections, its numbered steps, its `bash`
blocks and its "Expect:" prose. A shell variable carries a value from one command to a later one.
Each mechanical check is a flag that makes its command fail, or a bash test.

````markdown
1. List the notes, and keep the ID of the private one:

   ```bash
   bun verify use --feature notebook-pages
   bun verify db query "select is_private as private from notes order by is_private" --expect-data '{"rows":[{"private":0},{"private":1}]}'
   PRIVATE_ID=$(bun verify db query "select short_id from notes where is_private = 1" --get 'rows[0].short_id')
   ```

2. Open the private note:

   ```bash
   bun verify browser goto "/notebook/$PRIVATE_ID"
   bun verify browser snapshot --until-text 'marked this note private' --until-no-text 'Dear diary'
   bun verify browser screenshot
   bun verify judge 'The body is folded, and the page shows an Open button.'
   ```

   Expect: the line "The assistant marked this note private." above the Open button.
````

### The commands

```bash
# Print one value of the command's `data`, in place of the envelope.
ID=$(bun verify db query "select short_id from notes" --get 'rows[0].short_id')
# stdout → n9a

# Fail the command unless its `data` matches the JSON. Every command takes it.
bun verify action script-reply --text 'Done.' --expect-data '{"replies":1}'

# Hand the agent something to look at, with the evidence of the run's last command.
bun verify judge 'The body is folded.'

# A browser with no cookies, storage or open tabs, as `up` starts it.
bun verify browser reset

# Waits that fail on timeout: repeatable text, a URL, and a longer wait than the default.
bun verify browser snapshot --until-text 'Winter diary' --until-text 'Show private' --until-no-text 'Boiler notes'
bun verify browser snapshot --until-url '?private=1' --wait-ms 60000

# Run the query again until --expect-data holds.
bun verify db query "select count(*) as n from mails" --expect-data '{"rows":[{"n":1}]}' --wait-ms 30000

# The matched text of a terminal wait.
CODE=$(bun verify terminal wait --regex '[A-Z0-9]{5}-[A-Z0-9]{5}' --get 'match.text')
```

- `--get <path>` is a global flag. The path is `<key>` or `<key>[<index>]` parts joined by dots,
  such as `rows[0].short_id`, read from `data`. A key is `[A-Za-z_][A-Za-z0-9_]*`, and an index is a
  whole number from 0.
- With `--get`, the command prints the value and a newline on stdout: a string as it is, a number or
  a boolean as its text, and any other value as its JSON. It prints the envelope to stderr.
- With `--get`, a command that fails, or a path that holds no value, prints nothing on stdout and
  exits with the command's exit code, or with `check-failed` for a missing value.
- `--expect-data <json>` is a global flag. After the command succeeds, it fails the command with
  `check-failed` unless the data matches, and the error's message gives the expected and the actual
  value. An object matches when each of its keys matches the same key of the data, which may hold
  more keys. An array matches an array of the same length whose elements match in order. Any other
  value matches an equal value of the same JSON type: `1` never matches `"1"`.
- When `--expect-data` fails, its error lists each key path or array position that differs, such as
  `rows[1].private`, with the expected and the actual value, and nothing that matched. An array of
  the wrong length names the expected and the actual length.
- `judge <text>` is a built-in command. It needs a run, and its `data` is the text and the evidence
  of the last command in the run log with evidence.
- `browser reset`, the repeatable `--until-text`, `--until-no-text` and `--until-url`, and the
  snapshot's `--wait-ms` belong to `@wringer/browser`, the query's `--wait-ms` to `@wringer/db`, and
  `match.text` to `@wringer/terminal`.

### A sign-in command

A host defines a step that many journeys share, such as signing a browser in, as a repo command in
its registry. A repo command's `run` gets the driver clients, so it drives the browser and the
terminal as a journey would, and it writes one envelope.

```ts
// The host's registry. `ctx.drivers.browser` and `ctx.drivers.terminal` are the driver clients.
wringer.command({
  path: ['sign-in'],
  summary: 'Sign the browser in with an enrol code',
  args: z.strictObject({ reset: z.boolean().default(false) }),
  data: z.strictObject({ device: z.string() }),
  effect: 'write',
  run: async (args, ctx) => {
    if (args.reset) await ctx.drivers.browser.reset();
    // …get a code, fill the enrol form, wait for the conversation
    return { device: 'hallway tablet' };
  },
});
```

```bash
bun verify sign-in --reset
```

### `journey run`

`journey run <feature>` needs a run and a passed doctor. Its envelope passes when `status` is
`passed`, and fails with `check-failed` when `status` is `failed`, with the same `data`.

```ts
// gunshi, journey module. The `data` of the envelope.
interface JourneyResult {
  readonly feature: string;
  readonly target: string;
  readonly status: 'passed' | 'failed';

  // The envelope of each CLI call the script made, in order, cut as The result says.
  readonly commands: readonly JourneyCommandResult[];

  // The `judge` calls, in order.
  readonly judge: readonly { line: number; text: string; evidence: readonly Evidence[] }[];
  readonly stop: JourneyStop | null;
  readonly endState: string; // the text of `## End state`
  readonly final: readonly Evidence[]; // the last snapshot's evidence; `Evidence` from core
}

interface JourneyCommandResult {
  readonly command: string; // the envelope's command, such as `db.query`
  readonly ok: boolean;
  readonly durationMs: number;
  readonly error: { code: string; message: string; hint: string | null } | null;
  readonly evidence: readonly Evidence[];
}

interface JourneyStop {
  readonly step: number | null; // the numbered item of `## Journey`; null in a journey with none
  readonly line: number; // the line of the feature file
  readonly reason: 'command' | 'timeout';
  readonly shell: string; // the failing shell line, as bash ran it, with its variables filled
  readonly exitCode: number;
  readonly error: { code: string; message: string; hint: string | null } | null; // null for a bash test
  readonly data: unknown; // the failing CLI call's `data`, cut to 8 KiB, or null
  readonly expect: string | null; // the step's prose, such as its "Expect:" line
}
```

## Constraints

### Running

- The runner builds the script from the feature file with one script line per file line. Each line
  inside a `bash` block of `## Journey` keeps its text, and every other line is blank, so bash's
  line number is the file's line number.
- The script starts with `set -eo pipefail` and `shopt -s inherit_errexit`, and an `ERR` trap that
  writes the line number and the exit code to a file. bash writes each command, with its variables
  filled, to a trace file through `BASH_XTRACEFD`.
- The runner runs the script with bash from the repo root, with stdin closed. It writes the script's
  stdout and stderr to a file under the state folder, and never to its own stdout.
- The runner sets `WRINGER_JOURNEY` to a fresh ID in the script's environment. Each CLI call under
  it adds the ID to its envelope's event in the run log, and the runner reads its commands and its
  `judge` calls from the run log by that ID.
- The runner sets `WRINGER_TARGET` to the run's target, so a step that differs by target can test it
  with `case`.
- When the script exits non-zero, the runner builds the stop from the `ERR` trap's line, the trace's
  last command, and the last CLI call of the journey when it failed.
- The default timeout of `journey run` is 30 minutes, and `--timeout-ms` sets it. At the deadline,
  the runner kills the script's process group, and the run stops with reason `timeout`.
- `journey run` writes one event per numbered step as the step ends, which `--brief` leaves out.

### The result

- The envelope's `data` stays under core's 32 KiB data cap. When the result is too long, the runner
  cuts `stop.data` first, then drops the passed entries of `commands` from the first on, and then
  `endState`. It never drops `stop`.
- `final` holds the evidence of the journey's last `browser snapshot`. When the run stops after a
  browser call, and the registry has a `browser snapshot` command, the runner runs it once with no
  arguments, so `final` shows the page as the failure left it. When that snapshot fails, `final`
  keeps the evidence of the last snapshot before it.
- The result never holds a secret: the runner builds it from scrubbed envelopes.

### `done`

- `done` refuses a verdict when the last `journey run` of the feature on the current run, after the
  doctor last passed, failed. It fails with `check-failed`. The message names the line where the
  journey stopped and why. The hint tells the agent to fix the app or the journey, run
  `up --restart` and `doctor`, and run `journey run` again, or to report the feature as not
  verified.
- When no `journey run` of the feature ran on the current run, `done` works as it does today.
- `done` counts each CLI call of the script as it counts a command the agent runs. `journey run` and
  `judge` count as no drive.
- The report, the gate and the fingerprints stay as they are.
  [Verdicts and the gate](../architecture/verdicts.md) gives their rules.

### Lint

`lint` builds each journey's script as the runner does, parses it with `unbash`, a bash parser in
JavaScript, and walks the syntax tree. It reports each failure with the file and the line:

- `unbash` fails to parse the script, or `bash -n` fails on it;
- a CLI call fails the parser or its command's schema. `lint` finds each call as a command node of
  the tree, wherever it sits: in `$(…)`, after `||` or `&&`, in a pipeline, a heredoc or a continued
  line. A word that is one quoted variable, such as `"$PRIVATE_ID"`, passes the value checks of the
  flag it fills;
- a CLI call runs `up`, `down`, `attach`, `detach`, `done`, `publish` or `journey`, or sets the
  target with `use --target` or the global `--target`;
- a line turns off the stop at the first failure: `set +e`, or an or-list whose left side holds a
  CLI call and whose right side is `true` or `:`, such as `bun verify … || true`;
- a `local` or `export` line assigns a command's output, which hides the command's failure;
- a `--get` path or an `--expect-data` value fails to parse.

## Decisions

- **A journey is a bash script.** The same lines run by hand and in the runner, and bash already
  gives variables, tests and loops, so wringer adds no language of its own.
  [0002](../decisions/0002-a-journey-is-a-bash-script.md)
- **`--expect-data` stays beside `--get`.** In the host's 47 journeys, 69 of the 210 data checks
  compare two or more values, 192 values in all. One `--expect-data` checks each of them in one
  command, and `--get` would need a command or a variable per value. `--get` takes the captures and
  the 27 checks that need a bash test, such as "above 0".
- **The runner reads the commands from the run log.** Each call already writes its envelope there,
  so the runner needs no second channel from the script.
- **A shared step is a repo command.** The host writes it once with the driver clients, and wringer
  holds no sign-in of its own.
- **The agent still judges and runs `done`.** The runner returns what it can't check, and never
  records a verdict.

## Builder decides

- The names of internal functions, files and event types.
- Where gunshi writes the script, the trace and the output under the state folder.
- How `done` finds the last `journey run` of the feature in the run log.
- The wording of each error, lint failure and stop message.
- The tests, which include a run of a shop example journey through `journey run`.

## Out of scope

- A dependency between journeys, and reuse of an earlier pass. A journey that needs a shared step
  calls the host's command for it.
- A run of several features in one call.

## Migration

wringer's own verify skill, the shop example's `verify-shop` skill and the template in
`@wringer/gunshi` move to `journey run` in the same work. The template's "Check a change" runs
`journey run` in step 4, so the template's hash changes, and `lint` asks each host to take the new
template.

For each feature file, a host:

1. turns each mechanical clause of an "Expect:" line into a flag on its command, such as
   `--expect-data` or `--until-no-text`, or into a bash test on a `--get` value, and deletes the
   clause from the prose;
2. turns each value that a later command uses into a variable set from `--get`, and puts `"$NAME"`
   in place of its placeholder;
3. clicks an element by `--text` or by `--role` and `--name` in place of a `--ref` it copied from a
   snapshot, or reads the ref with `--get snapshot` and `grep`;
4. turns each "run it again, up to 5 times" into a wait flag, such as `--wait-ms`, or an `until`
   loop;
5. puts a `judge` line after each screenshot that the agent must look at;
6. replaces "run sign-in first" with the host's sign-in command;
7. runs `bun verify lint`, then `bun verify journey run <feature>` on a launch target.
