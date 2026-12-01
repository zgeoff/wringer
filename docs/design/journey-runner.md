# Journey runner

- **Status:** draft

This doc uses the words the [terms](../reference/terms.md) page defines: registry, target, command,
feature, journey, run, doctor, verdict, evidence and report.

Today an agent runs a feature's journey one `bun verify` command at a time, and reads each result
before it runs the next, so a journey of 40 commands costs about 50 model turns.
`bun verify journey run <feature>` runs the whole journey in one process: it reads the commands from
the feature's file, checks the expectations that a machine can check, fills each placeholder from an
earlier command's output, and stops at the first failure. The agent then judges the screenshots and
the end state in one turn, and runs `done` as before.

The owner approves this design, and then a builder builds the journey parser, the `lint` checks and
`journey run` in `@wringer/gunshi` from it. A host that moves its feature files to the format
follows [Migration](#migration).

## Shape

```mermaid
flowchart LR
  file[feature file] -->|"parse"| journey[parsed journey]
  journey -->|"needs= first"| need[needed journey]
  journey --> fill[fill placeholders]
  fill -->|"dispatch, in process"| app[the app]
  app --> checks["keep, expect"]
  checks -->|"next command"| fill
  checks -->|"stop or end"| result[journey result]
  result -->|"judge, then done"| agent[agent]
```

## Contracts

### The feature file

A feature file keeps its `## Journey` and `## End state` sections, and its `bash` blocks keep plain
CLI lines. The shell ignores each addition below, so a person can still paste a block into a shell
once they fill its placeholders:

1. One header comment under the title, which rendered Markdown hides.
2. A `target=` option in the info string of a `bash` code block.
3. Comment lines that start with `# wringer:`, each under the command it reads.

````markdown
# notebook-pages

<!-- wringer:journey needs=sign-in targets=local fresh -->

## Journey

1. Script the reply, and list the notes:

   ```bash
   bun verify use --feature notebook-pages
   bun verify action script-reply --notebook '{"title":"Boiler notes"}' --text 'Both notes are in.'
   # wringer:expect data.replies = 4
   bun verify db query "select short_id as id, is_private as private from notes order by is_private"
   # wringer:expect data.rows.length = 2
   # wringer:keep private-id = data.rows[1].id
   ```

2. Get a sign-in code. The code comes from a different command on each target:

   ```bash target=preview
   bun verify action enrol-code
   # wringer:keep code = data.code
   ```

   ```bash target=local
   bun verify terminal wait --regex '[A-Z0-9]{5}-[A-Z0-9]{5}'
   # wringer:keep code = data.screen.text ~ /[A-Z0-9]{5}-[A-Z0-9]{5}/
   ```

3. Open the private note:

   ```bash
   bun verify browser goto '/notebook/<private-id>'
   bun verify browser snapshot --until-text 'marked this note private'
   # wringer:expect data.snapshot lacks 'Dear diary'
   bun verify browser screenshot
   # wringer:judge The body is folded, and the page shows an Open button.
   ```

   Expect: the line "The assistant marked this note private." above the Open button.
````

The grammar, which gunshi's journey parser owns. It applies to the feature files of the verify
skill, `references/feature-<name>.md`:

````text
header     <!-- wringer:journey [needs=<feature>,...] [targets=<target>,...] [fresh] -->
fence      ```bash [target=<target>]
keep       # wringer:keep <name> = <path> [~ <regex>]
expect     # wringer:expect <path> <op> <value>
judge      # wringer:judge <text>

<name>     [a-z][a-z0-9-]*, written '<name>' inside single or double quotes in a command
<path>     (data|error) ( .<key> | [<index>] )*
<key>      [A-Za-z_][A-Za-z0-9_-]*; `.length` reads the length of an array or a string
<index>    an integer; a negative index counts from the end
<op>       = | != | > | >= | < | <= | has | lacks | matches
<value>    a JSON literal, a '...' string, or a <regex> after `matches`
<regex>    /<source>/<flags>: a JavaScript regex with the `u` flag added; `\/` is a slash;
           the flags may be i, m and s
'...'      a string; `\'` is an apostrophe; it may hold '<name>' placeholders
````

A command never holds a literal `<name>`: `--until-text '<h1>'` reads as a placeholder. Match such
text without its brackets.

The header and the block options:

- `needs=` lists the journeys that run before this one, in the same run.
  [Needed journeys](#needed-journeys) gives the rules.
- `targets=` lists the targets the journey runs on. On any other target, the journey is `skipped`
  and runs no command. With no `targets=`, the journey runs on every target.
- `fresh` marks a journey that runs once per `up`, because a second pass would trip on the state the
  first one left.
- A block with no `target=` runs on every target.

The directives:

- `keep` takes the value at the path. With `~ <regex>`, it takes the regex's first match in the
  string at the path, or the first group of that match when the regex has a group.
- `=` and `!=` compare deeply and strictly: `data.replies = 4` fails on the string `"4"`.
- `>`, `>=`, `<` and `<=` compare numbers. On any other value, the check fails.
- `has` and `lacks` test a substring of a string, or an element of an array that equals the value.
  On any other value, the check fails.
- `matches` tests a string against the regex. On any other value, the check fails.
- A `'...'` value that is one placeholder and nothing else takes the kept value with its type, so
  `data.count > '<first-count>'` compares numbers.
- `judge` hands a check to the agent, with the evidence of the command above it.
- An `expect` line whose path starts at `error` makes the command's failure the expected outcome.
  When the command then fails, the runner runs its `keep` and `expect` lines, and the run goes on.
  When it succeeds, `error` is null, and that `expect` line fails.

### The parsed journey

`lint` and the runner read a file through one parser, which never throws and reads nothing. A step
is one numbered item of `## Journey`, and its prose is the item's text after its last block. A
journey with no numbered list, or a block before the first item, belongs to a step whose `number` is
null.

```ts
const parsed = parseJourneyFile(file, 'notebook-pages', ['bun', 'verify']);
// → { header: { line: 3, needs: ['sign-in'], targets: ['local'], fresh: true },
//     steps: [{ number: 1, line: 7, blocks: [{ line: 9, target: null, commands: [...] }],
//               prose: null }, ...],
//     endState: '- Step 1: ...', problems: [] }
```

```ts
// gunshi, journey module.
interface JourneyCommand {
  readonly line: number;
  readonly text: string;
  readonly argv: readonly string[] | null; // null for an unclosed quote
  readonly placeholders: readonly string[];
  readonly directives: readonly Directive[]; // the `# wringer:` lines under it, in file order
}

type Directive =
  | { kind: 'keep'; line: number; name: string; path: JourneyPath; regex: RegExp | null }
  | { kind: 'expect'; line: number; path: JourneyPath; op: ExpectOp; value: ExpectValue }
  | { kind: 'judge'; line: number; text: string };
```

### The command

`journey run <feature>` needs a run and a passed doctor. Its own envelope never counts as a drive:
core's built-in command spec gains a field that keeps a command's envelope out of the drives, and
`journey run` sets it. Its envelope passes when `status` is `passed` or `skipped`, and fails with
`check-failed` when `status` is `failed`, with the same `data`.

```ts
// gunshi, journey module. The `data` of the envelope.
interface JourneyResult {
  readonly feature: string;
  readonly target: string;
  readonly status: 'passed' | 'failed' | 'skipped';

  // The needed journeys in run order, then this one.
  readonly journeys: readonly JourneyOutcome[];

  // Every journey command that ran, in order. The command that stopped the run is last. The
  // snapshot after a stop is no journey command, and `final` holds its evidence.
  readonly commands: readonly JourneyCommandResult[];

  // Each `judge` line whose command ran, in order.
  readonly judge: readonly JudgeRequest[];
  readonly stop: JourneyStop | null;

  // The text of this journey's `## End state` section.
  readonly endState: string;

  // The evidence of the last snapshot. See The result in Constraints.
  readonly final: readonly Evidence[]; // `Evidence` from core
}

interface JourneyOutcome {
  readonly feature: string;
  readonly status: 'passed' | 'failed' | 'skipped' | 'reused' | 'not-run';
  readonly kept: Readonly<Record<string, unknown>>; // the values this journey's `keep` lines took
}

interface JourneyCommandResult {
  readonly feature: string;
  readonly step: number | null; // the numbered item of `## Journey`; null in a journey with none
  readonly line: number;
  readonly command: string; // as it ran, with placeholders filled
  readonly ok: boolean;
  readonly durationMs: number;
  readonly dataPath: string; // a file under the state folder with the command's full `data`
  readonly evidence: readonly Evidence[];
  readonly checks: readonly { line: number; ok: boolean }[];
}

interface JudgeRequest {
  readonly feature: string;
  readonly step: number | null;
  readonly line: number;
  readonly text: string;
  readonly evidence: readonly Evidence[];
}

interface JourneyStop {
  readonly feature: string;
  readonly step: number | null;
  readonly line: number;
  readonly reason: 'command' | 'expect' | 'keep' | 'placeholder' | 'fresh' | 'timeout';
  readonly check: string | null; // the `# wringer:` line as written, for `expect` and `keep`
  readonly actual: unknown; // the value at the path, cut to 2 KiB
  readonly data: unknown; // the stopping command's `data`, cut to 8 KiB
  readonly error: { code: string; message: string; hint: string | null } | null;
  readonly expect: string | null; // the stopping step's prose, such as its "Expect:" line
  readonly notRun: number; // the commands after the stop that never ran on this target
}
```

A stopped run, cut to its last command:

```ts
// → { feature: 'notebook-pages', target: 'local', status: 'failed',
//     journeys: [{ feature: 'sign-in', status: 'reused', kept: { code: 'K3D9Q-7XW2M' } },
//                { feature: 'notebook-pages', status: 'failed', kept: { 'private-id': 'n9a' } }],
//     commands: [..., { feature: 'notebook-pages', step: 3, line: 39,
//                       command: 'browser snapshot --until-text "marked this note private"',
//                       ok: true, durationMs: 310, dataPath: '.wringer/.../journey/006.json',
//                       evidence: [...], checks: [{ line: 40, ok: false }] }],
//     judge: [],
//     stop: { feature: 'notebook-pages', step: 3, line: 40, reason: 'expect',
//             check: "data.snapshot lacks 'Dear diary'", actual: '- heading "Winter diary" ...',
//             data: { snapshot: '...' }, error: null,
//             expect: 'Expect: the line "The assistant marked this note private." ...', notRun: 2 },
//     endState: '- Step 1: ...', final: [{ kind: 'browser', path: '.wringer/.../snapshot.yaml', ... }] }
```

## Constraints

### Running

- The runner calls core's `dispatch` once per command, in the process of `journey run`. Each command
  writes its own envelope to the run log, and `done` counts it as it counts a command the agent ran.
- Each inner `dispatch` gets a copy of the session of `journey run` with these changes:
  - the target is the target of `journey run`, so a command never falls back to another saved
    target;
  - the feature is unset, so the journey's own `use --feature` line decides the feature;
  - the output writes nothing, so stdout carries only the events of `journey run` and its envelope;
  - the timeout is the command's own, which is the line's `--timeout-ms` or else the command's
    declared timeout or core's default, cut to the time left before the deadline of `journey run`.
- The default timeout of `journey run` is 30 minutes, and `--timeout-ms` sets it. With less than 5
  seconds left before the next command, the run stops with reason `timeout`, so the envelope still
  holds the whole result.
- `journey run` writes one event per numbered step as the step ends, which `--brief` leaves out.
- The runner runs the steps in file order. In a step, it runs each block whose `target=` is absent
  or names the run's target, and skips the other blocks.
- The runner fills each placeholder into a word after it splits the line into words, so a value that
  holds a quote or a space stays one word. It fills the text as it is, in a JSON flag too. A string
  goes in as it is. A number or a boolean goes in as its text. Any other value goes in as its JSON.
- The runner reads each command's full `data`: when `dispatch` wrote the data to `truncatedPath`,
  the runner reads that file before it runs the command's `keep` and `expect` lines.
- The runner runs a command's `keep` lines before its `expect` lines, so an `expect` value can use a
  value the same command kept.
- When a command fails and no `expect error.code` line sits under it, the run stops with reason
  `command`.
- When an `expect` line fails, the run stops with reason `expect`, and the runner runs no later
  line.
- When a `keep` path holds no value, or its regex finds no match, the run stops with reason `keep`.
- When a kept value holds a `[redacted:` marker of core's secret scrub, the run stops with reason
  `keep`, because the value can't fill a later command. A journey that needs a secret value runs
  that step by hand.
- When a command uses a placeholder that no `keep` filled, the run stops with reason `placeholder`
  before the command runs.
- When the file has a parse problem, or a line that the runner refuses, `journey run` fails with
  `usage` before its first command. Its `data` is `{ problems: [{ path, line, problem }] }`.
- The runner refuses these lines in a journey, and `lint` reports them:
  - a line of the `bash` block that doesn't call the CLI, such as `sleep 5`;
  - a CLI line with an environment assignment before it;
  - a CLI line that runs `up`, `down`, `attach`, `detach`, `done`, `publish`, `journey` or
    `use --target`;
  - a CLI line with the global `--target` or `--feature` flag.

### Needed journeys

- The runner runs the journeys that `needs=` lists before this one, depth first, each one once per
  call.
- A needed journey is `reused` when an earlier `journey run` envelope of the current run, written
  after the doctor last passed, lists it in `journeys` with status `passed`, whatever the status of
  the envelope. The runner takes its `kept` from that entry, and runs none of its commands.
- `up --restart` starts a new run, so a pass on an earlier run is never reused.
- A needed journey whose `targets=` leaves out the run's target is `skipped`, runs none of its own
  `needs=`, and the journeys after it still run.
- When a needed journey fails, the run stops there, and the journeys after it are `not-run`.
- A `fresh` journey stops with reason `fresh` before its first command when the run log holds an
  envelope with its feature, `use --feature` included, written after the doctor last passed. The
  stop's error has code `check-failed`, and its hint tells the agent to run `up --restart` and
  `doctor`. A `fresh` journey in `needs=` that passed is reused, because reuse runs none of its
  commands.

### The result

- The runner writes every command's full `data` to a file under the state folder, beside the
  evidence of `journey run`, and lists its path in `dataPath`. `publish` never uploads these files.
- The envelope's `data` stays under core's 32 KiB data cap. When the result is too long, the runner
  cuts `stop.data` first. Then it drops the entries in `commands` of the needed journeys, then the
  entries of the earliest steps, and then `endState`. It never drops `journeys`, `stop` or a failed
  entry, so a later run can always reuse a pass.
- `final` holds the evidence of the last `browser snapshot` the journey ran. When the run stops and
  the registry has a `browser snapshot` command, the runner runs it once with no arguments after the
  stop, so `final` shows the page as the failure left it. It runs only when an earlier command of
  the call ran a `browser` command. The snapshot is a read, and it counts as a drive as any command
  does, but `commands` never lists it. When that snapshot fails, `final` keeps the evidence of the
  last snapshot before it, and the stop stays as it was.
- The result never holds a secret: the runner builds it from scrubbed envelopes.

### Lint

`lint` parses every feature file of the skill with the journey parser, and reports each failure with
the file and the line:

- a `# wringer:` line whose verb, path, operator, value or regex fails to parse, or one with no
  command above it in its block;
- an option in the header or in a code block's info string that it doesn't know, so a typo such as
  `targt=local` fails;
- a `needs=` name that is no feature of the registry or has no feature file, or a cycle of `needs=`;
- a `# wringer:` line or a header outside the place the grammar gives;
- a `targets=` or `target=` name that the registry doesn't declare;
- a placeholder that no earlier `keep` fills on each target that runs the command, counting the
  `keep` lines of each needed journey on the targets that journey runs on;
- a name that two `keep` lines fill on a target that runs both, across needed journeys too;
- a `<...>` in a command that isn't a valid placeholder, such as `<first id>`;
- each line that [Running](#running) says the runner refuses.

`lint` keeps its check that each command parses against its schema. A word that is a placeholder and
nothing else passes every value check of the flag or the positional it fills: lint gives it the
value `0` on a number flag and its own text elsewhere, and ignores each schema issue of that flag.
Core's `prepareArgs` returns each issue's key for this. The runner checks the filled value when it
runs the command. A word that holds a placeholder and other text is checked as a string. A
placeholder in a command name, a flag name, or a `--feature` or `--target` value is a lint failure.

### `done`, the report and staleness

- `done`, the report, the gate and the fingerprints stay as they are. Each journey command leaves
  the same envelope in the run log as it does when an agent runs it. The run log also holds the
  envelope of `journey run` and of the snapshot after a stop.
- The rules for `done` and staleness in [Verdicts and the gate](../architecture/verdicts.md) stay in
  force.
- `done` never counts the envelope of `journey run` as a drive. It counts each command that
  `journey run` dispatches: the journey commands, and the snapshot after a stop.

## Decisions

- **The checks sit in shell comments under each command.** A check stays next to the command it
  reads, and inserting a command moves no check onto another command. Bash and the existing parser
  both skip the lines, so every block still runs by hand. The `wringer:` prefix lets `lint` report
  an unknown verb, where a plain `# expect` would read as an ordinary comment.
- **A file with no `# wringer:` lines already runs.** The runner then checks only that each command
  succeeds, so a host migrates one journey at a time.
- **`journey run` lives in gunshi, beside `lint`.** Only gunshi knows the skill folder, the CLI's
  words and the parser that turns a line into a command, and the runner needs all three. Core
  exports what the runner needs from it: the redaction marker, the run log's events and a way to
  write a file under the state folder.
- **The agent still judges and runs `done`.** The runner returns what it can't check, and never
  records a verdict.
- **The "Expect:" prose keeps only what no `# wringer:` line checks.** A clause in both places can
  drift, and a person reads the `# wringer:` lines as easily as the prose.

## Builder decides

- The names of internal functions, files and event types.
- How the runner finds earlier `journey run` envelopes in the run log.
- The signatures of what core exports for the runner: the redaction marker and the file writer.
- How the runner quotes the filled words in `command`.
- The tests, which include a run of a shop example journey through `journey run`.
- The wording of each lint failure and stop message, and the text of the event line per step.
- Whether the lint failures of the new format take a new value of the `check` field.

## Out of scope

- A batch run of several features in one call. The agent runs `journey run` once per feature.
- Arithmetic in an `expect` value, such as "one more than the first count". Such a check uses `>`
  with a kept value, or a `judge` line.
- Retries, and a run that starts at a later step. A journey that waits uses a command's own wait
  flag, such as `--until-text`, and a rerun after a failure starts from a fresh `up` anyway.
- Recording a verdict from `journey run`.

## Migration

wringer's own verify skill, the shop example's `verify-shop` skill and the template in
`@wringer/gunshi` move to the format in the same work. The template's "Check a change" runs
`journey run` in step 4, so the template's hash changes, and `lint` asks each host to take the new
template.

A host migrates after it updates `@wringer/gunshi`. For each feature file:

1. Add the header when the journey needs another journey, runs on some targets only, or runs once
   per `up`. Delete the prose that said the same, such as "run sign-in first".
2. Give each block that runs on one target only a `target=` option, and turn a command written in
   prose for one target into such a block.
3. Rename each placeholder with a space, such as `<first id>` to `<first-id>`, and add a `keep` line
   under the command whose output fills it.
4. Turn each clause of an "Expect:" line that a machine can check into an `expect` line, and delete
   it from the prose. Turn a clause that needs an eye into a `judge` line, or leave it in the prose.
5. Run `bun verify lint`, then `bun verify journey run <feature>` on a launch target.

## Open questions

- **Should `done` refuse a verdict after a failed `journey run`?** The owner settles it. Until then,
  `done` stays as it is, and the skill tells the agent to skip `done` when the journey stopped
  because of the change.
