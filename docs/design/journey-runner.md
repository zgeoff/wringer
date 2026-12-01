# Journey runner

- **Status:** draft

This doc uses the words the [terms](../reference/terms.md) page defines: registry, target, command,
feature, journey, run, doctor, verdict, evidence and report.

Today an agent runs a feature's journey one `bun verify` command at a time, and reads each result
before it runs the next, so a journey of 40 commands costs about 50 model turns.
`bun verify journey run <feature>` runs the journey's commands in one process and stops at the first
command that fails. The agent then judges the screenshots and the end state in one turn, and runs
`done` as before. Each mechanical check is a flag on the command it checks, which makes the command
fail when the check fails, so the runner checks only exit codes.

The owner approves this design, and then a builder builds `journey run`, the check flags and the
`done` refusal from it. A host that moves its feature files to the runner follows
[Migration](#migration).

## Shape

```mermaid
flowchart LR
  file[feature file] -->|"parse"| journey[commands]
  journey --> fill[fill placeholders]
  fill -->|"dispatch, in process"| app[the app]
  app -->|"exit 0: keep values"| fill
  app -->|"first failure, or the end"| result[journey result]
  result -->|"judge, then done"| agent[agent]
```

## Contracts

### The feature file

A feature file keeps its `## Journey` and `## End state` sections, its numbered steps, its `bash`
blocks of plain CLI lines and its "Expect:" prose. It gains two kinds of comment line, each under
the command it reads. The shell ignores both, so a person can still paste a block into a shell once
they fill its placeholders.

````markdown
1. List the notes, and keep the ID of the private one:

   ```bash
   bun verify use --feature notebook-pages
   bun verify db query "select short_id as id, is_private as private from notes order by is_private" --expect-data '{"rows":[{"private":0},{"private":1}]}'
   # wringer:keep private-id = data.rows[1].id
   ```

2. Open the private note:

   ```bash
   bun verify browser goto '/notebook/<private-id>'
   bun verify browser snapshot --until-text 'marked this note private' --until-no-text 'Dear diary'
   bun verify browser screenshot
   # wringer:judge The body is folded, and the page shows an Open button.
   ```

   Expect: the line "The assistant marked this note private." above the Open button.
````

```text
keep       # wringer:keep <name> = <path>
judge      # wringer:judge <text>

<name>     [a-z][a-z0-9-]*, written '<name>' inside single or double quotes in a later command
<path>     data ( .<key> | [<index>] )*
<key>      [A-Za-z_][A-Za-z0-9_]*
<index>    a whole number from 0
```

- `keep` takes the value at the path in the command's `data`. A string fills the placeholder as it
  is, a number or a boolean as its text, and any other value as its JSON.
- `judge` hands the agent something to look at, with the evidence of the command above it.
- A command never holds a literal `<name>`: `--until-text '<h1>'` reads as a placeholder. Match such
  text without its brackets.

### The check flags

Each flag makes its command fail with `check-failed` when the check fails, with the expected and the
actual value in the error's message. Each flag works the same when an agent runs the command by
hand.

```bash
# Every command: a partial match of the command's `data`.
bun verify db query "select kind from records order by sequence" --expect-data '{"rows":[{"kind":"erasure.started"},{"kind":"erasure.finished"}]}'
bun verify action script-reply --text 'Done.' --expect-data '{"replies":1}'

# browser snapshot: repeatable text waits, a URL wait and a longer wait.
bun verify browser snapshot --until-text 'Winter diary' --until-text 'Show private' --until-no-text 'Boiler notes'
bun verify browser snapshot --until-url '?private=1' --timeout-ms 60000

# db query: run the query again until --expect-data holds.
bun verify db query "select count(*) as n from mails" --expect-data '{"rows":[{"n":1}]}' --wait-ms 30000

# browser reset: a browser with no cookies, storage or open tabs, as `up` starts it.
bun verify browser reset

# terminal wait: the matched text in data.match.text.
bun verify terminal wait --regex '[A-Z0-9]{5}-[A-Z0-9]{5}'
# → { session: 'enrol-code', match: { row: 3, col: 6, text: 'K3D9Q-7XW2M' }, screen: { ... } }
```

`--expect-data` matches like this:

- An object matches when each of its keys matches the same key of the data. The data may hold more
  keys.
- An array matches an array of the same length whose elements match in order.
- Any other value matches an equal value of the same JSON type: `1` never matches `"1"`.

### The command

`journey run <feature>` needs a run and a passed doctor. Its envelope passes when `status` is
`passed`, and fails with `check-failed` when `status` is `failed`, with the same `data`.

```ts
// gunshi, journey module. The `data` of the envelope.
interface JourneyResult {
  readonly feature: string;
  readonly target: string;
  readonly status: 'passed' | 'failed';

  // Every journey command that ran, in order. The command that stopped the run is last.
  readonly commands: readonly JourneyCommandResult[];

  // Every value a `keep` line took.
  readonly kept: Readonly<Record<string, unknown>>;

  // Each `judge` line whose command ran, in order.
  readonly judge: readonly JudgeRequest[];
  readonly stop: JourneyStop | null;

  // The text of the `## End state` section.
  readonly endState: string;

  // The evidence of the last snapshot. See The result in Constraints.
  readonly final: readonly Evidence[]; // `Evidence` from core
}

interface JourneyCommandResult {
  readonly step: number | null; // the numbered item of `## Journey`; null in a journey with none
  readonly line: number;
  readonly command: string; // as it ran, with placeholders filled
  readonly ok: boolean;
  readonly durationMs: number;
  readonly dataPath: string; // a file under the state folder with the command's full `data`
  readonly evidence: readonly Evidence[];
}

interface JudgeRequest {
  readonly step: number | null;
  readonly line: number;
  readonly text: string;
  readonly evidence: readonly Evidence[];
}

interface JourneyStop {
  readonly step: number | null;
  readonly line: number;
  readonly reason: 'command' | 'keep' | 'placeholder' | 'timeout';
  readonly command: string | null; // the line as it ran, or as written when it never ran
  readonly error: { code: string; message: string; hint: string | null } | null;
  readonly data: unknown; // the stopping command's `data`, cut to 8 KiB
  readonly expect: string | null; // the stopping step's prose, such as its "Expect:" line
  readonly notRun: number; // the journey commands after the stop that never ran
}
```

## Constraints

### Running

- The runner reads the `bash` blocks of `## Journey` in file order, and runs each CLI line through
  core's `dispatch`, in the process of `journey run`. Each command writes its own envelope to the
  run log, and `done` counts it as it counts a command the agent ran.
- Each inner `dispatch` gets a copy of the session of `journey run` with these changes:
  - the target is the target of `journey run`, so a command never falls back to another saved
    target;
  - the feature is unset, so the journey's own `use --feature` line decides the feature;
  - the output writes nothing, so stdout carries only the events of `journey run` and its envelope;
  - the timeout is the line's `--timeout-ms`, or else the command's own, cut to the time left before
    the deadline of `journey run`.
- The default timeout of `journey run` is 30 minutes, and `--timeout-ms` sets it. With less than 5
  seconds left before the next command, the run stops with reason `timeout`, so the envelope still
  holds the whole result.
- `journey run` writes one event per numbered step as the step ends, which `--brief` leaves out.
- The runner splits a line into words, then fills each placeholder into its word, so a value that
  holds a quote or a space stays one word.
- When a command fails, the run stops with reason `command`.
- When a `keep` path holds no value, the run stops with reason `keep`.
- When a kept value holds a `[redacted:` marker of core's secret scrub, the run stops with reason
  `keep`, because the value can't fill a later command.
- When a command uses a placeholder that no earlier `keep` filled, the run stops with reason
  `placeholder` before the command runs.
- The runner refuses a journey with any of these lines, with `usage`, before its first command, and
  its `data` is `{ problems: [{ path, line, problem }] }`:
  - a `# wringer:` line that fails to parse, or one with no command above it in its block;
  - a line of a `bash` block that doesn't call the CLI, such as `sleep 5`;
  - a CLI line with an environment assignment before it;
  - a CLI line that runs `up`, `down`, `attach`, `detach`, `done`, `publish`, `journey` or
    `use --target`;
  - a CLI line with the global `--target` or `--feature` flag.

### The result

- The runner writes every command's full `data` to a file under the state folder, and lists its path
  in `dataPath`. When `dispatch` wrote the data to `truncatedPath`, the runner reads that file
  first, so a `keep` reads the full data. `publish` never uploads these files.
- The envelope's `data` stays under core's 32 KiB data cap. When the result is too long, the runner
  cuts `stop.data` first, then drops the passed entries of `commands` from the first step on, and
  then `endState`. It never drops `stop`.
- `final` holds the evidence of the last `browser snapshot` the journey ran. When the run stops
  after a `browser` command ran, and the registry has a `browser snapshot` command, the runner runs
  it once with no arguments, so `final` shows the page as the failure left it. That snapshot counts
  as a drive, as any command does, and `commands` never lists it. When it fails, `final` keeps the
  evidence of the last snapshot before it.
- The result never holds a secret: the runner builds it from scrubbed envelopes.

### `done`

- `done` refuses a verdict when the last `journey run` of the feature on the current run, after the
  doctor last passed, failed. It fails with `check-failed`. The message names the line where the
  journey stopped and why. The hint tells the agent to fix the app or the journey, run
  `up --restart` and `doctor`, and run `journey run` again, or to report the feature as not
  verified.
- When no `journey run` of the feature ran on the current run, `done` works as it does today.
- `done` never counts the envelope of `journey run` as a drive. It counts each command that
  `journey run` dispatches: the journey commands, and the snapshot after a stop.
- The report, the gate and the fingerprints stay as they are.
  [Verdicts and the gate](../architecture/verdicts.md) gives their rules.

### Lint

`lint` reports each journey line that the runner refuses, and each placeholder that no earlier
`keep` in the same journey fills, with the file and the line. It keeps its check that each command
parses against its schema. A word that is a placeholder and nothing else passes the value checks of
the flag it fills: lint gives it `0` on a number flag and its own text elsewhere.

## Decisions

- **Checks are command flags.** A flag makes its command fail, so a journey's commands check the app
  whether the runner or an agent runs them, and the runner needs no checker of its own.
- **`--expect-data` is one flag for every command.** A partial match of JSON covers the row checks
  of `db query` and the counts of each action with no flag per command, and JSON adds no syntax to
  learn.
- **The runner stops at the first failure.** Each later command of a journey depends on the state
  the earlier ones left.
- **`journey run` lives in gunshi, beside `lint`.** Only gunshi knows the skill folder, the CLI's
  words and the parser that turns a line into a command, and the runner needs all three.
- **The agent still judges and runs `done`.** The runner returns what it can't check, and never
  records a verdict.

## Builder decides

- The names of internal functions, files and event types.
- How `done` finds the last `journey run` envelope of the feature in the run log.
- How `--expect-data` reaches every command: a global flag that `dispatch` checks after the command
  succeeds is one way.
- The wording of each error, lint failure and stop message.
- The tests, which include a run of a shop example journey through `journey run`.

## Out of scope

- A comment line that checks a value, a dependency between journeys, reuse of an earlier pass, and a
  block that runs on one target only.
- Retries of a whole step. A command that waits takes a wait flag, such as `--until-text` or
  `--wait-ms`.
- A run of several features in one call.

## Migration

wringer's own verify skill, the shop example's `verify-shop` skill and the template in
`@wringer/gunshi` move to `journey run` in the same work. The template's "Check a change" runs
`journey run` in step 4, so the template's hash changes, and `lint` asks each host to take the new
template.

For each feature file, a host:

1. turns each mechanical clause of an "Expect:" line into a check flag on its command, and deletes
   it from the prose;
2. adds a `keep` line under each command whose output a later command uses, and renames a
   placeholder with a space, such as `<first id>` to `<first-id>`;
3. clicks an element by `--text` or by `--role` and `--name` in place of a `--ref` it copied from a
   snapshot;
4. starts a journey that needs a signed-in browser with `browser reset` and the sign-in steps;
5. runs `bun verify lint`, then `bun verify journey run <feature>` on a launch target.
