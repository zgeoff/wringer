# Feature maps

- **Decision records:** [0004](../../decisions/0004-wringer-helps-agents-check-their-own-work.md)

A feature file is a map of one feature: what it holds, how a user reaches it, how to drive it, and
what misleads. An agent reads the map, decides what its change needs checked, and drives that. The
repo's `verify` skill holds the rules for what counts as proof, once. The `lint` command keeps each
map's commands valid, and the topics of the `guide` command tell an agent how to survey an app and
write its maps.

## Shape

```mermaid
flowchart LR
  registry -->|"name, summary, area"| index[features.md]
  agent -->|"1. finds the feature"| index
  agent -->|"2. reads"| file[feature file]
  agent -->|"3. drives"| app
  lint -->|"parses wringer blocks"| file
  lint -->|"compares"| index
  guide -->|"writes"| file
```

## Contracts

A feature file has an opening paragraph and four sections, in this order. This is the shop example's
`feature-place-order.md`:

````markdown
# place-order

A shopper places an order from the shop page. The page shows the new order's ID, and the order joins
the list the orders API returns.

## Sub-features

- place-from-page: the Place order button creates an order, and the heading reads "Order <id>
  placed".
- order-count: each order placed adds one to the count the orders API returns.

## How a user reaches it

- Open the shop page at `/`, and press the button named "Place order".

## How to drive it

```wringer
bun verify:shop browser goto /
bun verify:shop browser click --role button --name 'Place order'
bun verify:shop browser snapshot --until-text placed
bun verify:shop orders count
```

- Read the count before and after an order with `orders count`: the page alone doesn't show that the
  order was stored.

## Gotchas

- The heading holds a new order ID each time. Wait for the word "placed", never for a whole heading.
````

```ts
// core. A feature is a name, a summary and an area. Nothing else.
export interface FeatureDefinition {
  readonly name: string; // its file is references/feature-<name>.md in the skill folder
  readonly summary: string; // one line, shown in the index
  readonly area: string; // the index groups features by area, in registry order
}

// `features` returns this, in place of each feature's paths and reach.
// { features: [{ name, summary, area, file }], markdown?: string } // `markdown` with --markdown
```

`features --markdown` prints the index, and `references/features.md` holds it:

```markdown
# Features

## Ordering

- [place-order](feature-place-order.md): Place an order from the shop page
- [order-failure](feature-order-failure.md): Show on the page that an order failed

## Orders API

- [list-orders](feature-list-orders.md): List the placed orders through the orders API
```

`lint` gives each failure and each warning a check ID:

```ts
// gunshi, lint. `data.failures` fails `lint`. `data.warnings` is new: `lint` prints each one and
// still passes. Both lists hold items of today's shape: { check, where, problem }.
type LintFailureCheck =
  | 'command' // replaces `journey`: a line of a `wringer` block isn't one valid command
  | 'feature-file' // changed: a missing file, a file with no feature, a missing or extra section
  | 'feature-table' // as today: features.md differs from `features --markdown`
  | 'registry' // as today, less the path rule: a target uploads evidence with no upload hook
  | 'template'; // as today: the skill records another template version
type LintWarningCheck = 'script'; // new: a feature file reads like a test script
// The `paths` and `unclaimed` checks are removed.
```

The skill template's `SKILL.md` has these sections. Three are new or rewritten, and the rest stay as
they are:

| Section                                                               | Holds                                                                                         |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Key rules, References                                                 | as today                                                                                      |
| Check a change                                                        | rewritten: find the feature in the index, read its map, start a run, drive, `done`, `publish` |
| What counts as proof                                                  | new: the rules every check keeps, stated once                                                 |
| Keep the map true                                                     | new: when to fix a map, and what belongs in one                                               |
| Read the envelope, Targets, Commands, Edit the skill and the registry | as today, less the journey and gate text                                                      |

## Constraints

- A feature file has exactly the sections `Sub-features`, `How a user reaches it`, `How to drive it`
  and `Gotchas`, in that order, under one `#` title that equals the feature's name.
- Every line of a `wringer` block is one whole command as the agent would type it, a blank line, or
  a `#` comment. A line with shell syntax, such as a pipe, a variable or an `if`, fails the
  `command` check.
- `lint` checks that each `wringer` line is one command and nothing more, then runs it through the
  CLI's own parser and the command's argument schema. A command or flag the registry lacks fails the
  `command` check.
- A code block marked `bash` or `sh` in a feature file fails the `feature-file` check. Its hint says
  to move a command to a `wringer` block and an exact check to a test.
- `lint` still checks each command line in a `bash` block of `SKILL.md` and of every other
  reference, as today.
- `lint` warns with `script` when a feature file has a `wringer` block of more than 8 lines, a line
  with `--expect-data`, or a numbered list.
- A map may say in order how a user reaches something, and what the user then sees. It holds no
  sequence of commands with a result to assert after each one. That sequence is a test.
- A feature file describes behaviour that a user can see, such as "the heading reads 'Order <id>
  placed'". It holds no value that only a fixture gives, such as a seeded order's ID or a row count
  after a known script. The "Keep the map true" section tells the agent to leave such a value out of
  the map and move it to the repo's tests. `lint` checks none of it beyond the `script` warning.
- "What counts as proof" holds these rules, in the template's words:
  - Drive the path a user takes. Use a query command to read state before and after that path, and
    never to make the change the user would make.
  - Run `use --feature` before you drive a feature, so that its commands and evidence count towards
    its verdict.
  - Run `doctor` before you drive, and act on its warnings.
  - Cover each way in, and each of the success, cancel, error, empty and reload paths that the
    change can affect.
  - Check an effect beyond the page, such as a stored row, a log line or a response.
  - When a path can't be reached, name it in `done`, say what blocks it, and drive the closest path
    that can.
- "Keep the map true" holds these rules:
  - When a map disagrees with the app, fix the map in the same pull request.
  - When a change adds or changes behaviour, update the map in the same pull request.
  - Keep a map at the level of behaviour, and short enough to drive without reading the source.
  - Split a file when one of its sections needs its own preconditions.
- The rules of "What counts as proof" and "Keep the map true" appear in the same words in the skill
  template and in the guide topics `create`, `maintain` and `fresh-subagent-brief`. A test compares
  those lines.
- The guide keeps its topics. `maintain` covers wiring `lint` into CI, fixing a map and upgrading
  the template. `create` is the topic that the registry's error for a removed field names.
- `guide create` tells an agent to survey the app before it writes a map: its pages, commands,
  endpoints and tools, then one feature per area of behaviour. When the repo has older feature files
  or tests, the agent reads them as notes, and ports no check from them by rule.
- `guide prove` tells the agent that set up a repo to make a small change to the repo's app, and to
  send a fresh subagent the skill and that change. The proof passes when the subagent finds the
  feature in the index, drives what the change touches, records a verdict with its claim, and names
  no gap in the skill or the map.
- This build runs `guide prove` against the shop example, and its pull request shows the subagent's
  verdict.

## Decisions

- **A feature file is a map, with no scripted steps and no values for a test to assert.** A scripted
  journey is a weaker copy of a test, and an agent that improvises from a map covers more than one
  path. [0004](../../decisions/0004-wringer-helps-agents-check-their-own-work.md)
- **The agent matches its change to features through the index.** A feature lists no paths, and
  wringer never works out which features a change reaches.
- **Commands sit in `wringer` blocks that `lint` parses,** so a renamed command or flag fails `lint`
  at once.
- **A repo with older feature files gets a rewrite.** An agent evaluates the app's features afresh.
  The older files and the tests are a starting point, and nothing in them is kept by rule.

## Designer's calls and assumptions

- **The registry stays the list of features, with a new `area` field.** `use --feature`, `done` and
  the evidence folders already read names from the registry, and `lint` already compares the index
  with it. Reading the list from the files' own titles would save one edit per new feature, and
  would move name checks from a typed registry to a folder read.
- **`script` is a warning.** A long block is sometimes right, and so is a numbered list of how a
  user reaches a page. The hint tells the agent what belongs in a test.
- **A `bash` block in a feature file is a failure.** One shell block is where a script starts, and
  the `wringer` block gives every command a home.
- **The guide does the rewrite of a repo with older files.** One topic then serves a new repo and an
  old one. The agent lists, in its pull request description, each older check that guards something
  real and has no test.
- **A `wringer` line gets a stricter check than a line in another reference.** The scanner that
  `lint` runs over `SKILL.md` today stops at the first shell operator and checks what came before
  it, so `status | cat` passes as `status`. A `wringer` line with any shell operator, variable or
  substitution fails. The builder keeps the scanner for the `bash` blocks of `SKILL.md` and the
  other references when the journey code goes.

## Accepted risks

- **A map falls behind the app when a change skips it.** It reaches the next agent that reads the
  map, which finds the mismatch when it drives the feature, and fixes the map in its own pull
  request.
- **A map misses behaviour that nobody wrote down.** It reaches an agent that checks a change to
  that behaviour with no map entry to guide it. A reviewer sees the gap in the verdict's claim, and
  the next edit of the map closes it.

## Builder decides

- The wording of each template section and each lint hint.
- How `lint` finds a numbered list.
- How the test compares the shared lines of the templates and the guide.
- The areas and the maps of the shop example, and of wringer's own registry.

## Out of scope

- Scripted journeys, `journey run` and `judge`. [Verdicts and the report](./verdicts-and-report.md)
  removes them.
- A schedule or a command for a full run-through of every feature.
- Rewriting the maps of any repo other than this one.
