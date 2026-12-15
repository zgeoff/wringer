# Create

Write the verify CLI, its registry and the repo's verify skill

Add the verify CLI, its
[registry](https://github.com/zgeoff/wringer/blob/761579de/docs/reference/terms.md#registry) and the
repo's `verify` skill. `create-verify-registry.ts` in the template shows one target, driver, action,
repo command, doctor check and feature, on the builder that `createWringer` returns.

## Steps

When a step's "Expect" does not hold, fix the cause and run the step again before you go on.

1. Install each driver the app needs, at an exact version, such as
   `bun add --dev --exact @wringer/http`. Expect: each one in `devDependencies`.

   | Driver              | Drives                                       |
   | ------------------- | -------------------------------------------- |
   | `@wringer/browser`  | a page, through its accessibility tree       |
   | `@wringer/http`     | the app's HTTP API                           |
   | `@wringer/db`       | SQL on the app's SQLite or Postgres database |
   | `@wringer/stream`   | the app's logs, recorded for the whole run   |
   | `@wringer/terminal` | a text program, through its screen           |
   | `@wringer/mcp`      | the tools of an MCP server                   |

   For `@wringer/browser`, also add `playwright-core` with `bun add --dev --exact playwright-core`.
   Expect: `playwright-core` in `devDependencies`. The first `bun verify up` installs the Chromium
   headless shell build that this copy launches.

   Each driver adds its own commands and its own doctor check. Its README in `node_modules/` gives
   its config for a target.

2. Add `.wringer/` to `.gitignore`. The CLI keeps each run's state and evidence there.
3. Copy `verify.ts` and `create-verify-registry.ts` from the template
   (`bunx wringer-gunshi guide template` names its folder) into `scripts/verify/`. Add
   `"verify": "bun scripts/verify/verify.ts"` to the `scripts` of `package.json`. Expect:
   `bun verify --help` lists the template's commands.
4. In `create-verify-registry.ts`, write the `local` target with `mode: 'launch'` and
   `access: 'read-write'`. Its `launch` function returns:
   - `command`: the command a developer runs to start the app;
   - `env`: the app's environment. Point the app's state at `ctx.runDirectory` here, such as a
     SQLite file, so each run starts clean. For a database server, name a database per run;
   - `ready`: a function that the CLI calls with each line the app prints. Return `null` until the
     line shows the app is ready. Then return the app's endpoints, such as
     `{ web: 'http://127.0.0.1:4100' }`. The drivers use the `web` endpoint unless a driver's config
     sets another `endpoint`.

     A JSON object line arrives as that object. Any other line arrives as `{ message: <the line> }`,
     so match plain text on `line['message']`.

   `up` waits 120 s for the app's ready line and the drivers' services. When a start takes longer,
   such as an app that builds itself first, set the target's `readyTimeoutMs` to its slowest start
   on a loaded machine, with room to spare.

5. Write a target with `mode: 'attach'` for each instance that runs apart from the CLI, such as a
   staging or a production deployment. Its `endpoints` function returns the instance's URLs. Give a
   target `access: 'read-only'` when agents must never write there, such as production, and a
   `refusalHint` that tells the agent where to report a write it needed.
6. Under each target's `drivers`, give a config for each driver the target allows. A target with no
   config for a driver refuses that driver's commands.
7. Write an action with `.action` for each setup step a check needs and a user can't do quickly in
   the app, such as seeding a record. The CLI runs it as `bun verify action <name>`.
8. Write a repo command with `.command` for a read that shows what the page doesn't, such as the
   stored rows. Give it `effect: 'read'`: the CLI treats a command without one as a write, and a
   read-only target refuses a repo command that writes. Give no command a flag that takes an
   expected value and fails on a mismatch, such as `--count`. Such a flag is a test that nobody
   runs, so put its check in the repo's tests. When an action or a command works only on some
   targets, list them in its `targets`. On any other target, the action or command fails with
   `target-not-allowed`.
9. Write a doctor check with `.check` for each thing that must hold before a check of the app means
   anything, such as an API that answers. When a check holds only on some targets, list them in its
   `targets`; the doctor reports it as `skipped` on the rest. Then run
   `bun verify use --target local`, then `bun verify up`, then `bun verify doctor`. Expect:
   `data.passed: true`. `use --target` selects the launch target: `up` refuses an attach target with
   a `usage` error.
10. Survey the app before you write a map, with the app running. List its pages, its commands, its
    endpoints and its tools, from its routes, its entry points and its README, and use each one once
    with the CLI. Then name one feature for each area of behaviour you found, such as placing an
    order. When the repo has older feature files or tests, read them as notes on what the app does,
    and port no check from them by rule. Run `bun verify down`.
11. Write each feature with `.feature`, and give it a `name`, a one-line `summary` and an `area`.
    The `area` is the part of the app the feature belongs to, such as `Ordering`. The index groups
    the features by `area`, in the order you list them in the registry. When no command can drive a
    feature, still write it, and end its summary with what blocks it, such as
    `(can't be driven: no command sends a push)`. Then run `bun verify features`. Expect: each
    feature, with its summary, its area and the path of its file.
12. Copy `verify/` from the template to the skill folder, `.claude/skills/verify/` by default. When
    the repo keeps its skills in `.agents/skills/`, and `.claude/skills` links there, copy it to
    `.agents/skills/verify/` instead. Then pass that path as the `skill` option of `runVerify` in
    `verify.ts`, so `lint` checks that folder. Rewrite the frontmatter's `name` and `description`
    and the `#` title for the app. Set `metadata.wringer-command` to the command that runs the
    script, `bun verify` by default. Rewrite the `<!-- repo: conventions -->` block with how to
    drive this app, and the baseline every check starts from. Write each fact that holds for every
    feature here once, and keep it out of the maps:
    - how to start each target, which one to check a change on, and what to do on a refusal;
    - what an agent can't learn from `--help` about the actions and repo commands, such as the order
      to run them in. Leave out what `--help` says: a copy of it goes stale;
    - how to sign in, the fixtures that exist, and harness facts such as a fake clock.
13. Delete `references/feature-add-item.md`, and write one `references/feature-<name>.md` per
    feature, as [Write a map](#write-a-map) says. Then run
    `bun verify features --markdown --get markdown > <skill folder>/references/features.md` to
    replace the template's example index with the repo's.
14. Run `bun verify lint`. Expect: `ok: true` and an empty `data.failures`. A warning does not fail
    `lint`: read each one, and keep what it names only when the map needs it.
15. Run `bun verify --help`, then `bun verify <group> --help` for each group it lists, such as
    `action`. Expect: every action and repo command, each marked `[read]` or `[write]`.

## Write a map

A feature file is a map of one feature. Write it for an agent who decides from it what a change
needs checked, and drives that. Write the map from what you saw the app do in the survey, in the
shape under "Write a map" in the skill's `references/edit-the-skill.md`.

Write each line of a `wringer` block as one whole command, as an agent types it. `lint` runs each
line through the CLI's parser. It fails a line with a pipe, a variable or a substitution, and it
fails any `bash` block in a feature file. Run each command yourself before you write it down.

In a map, you may say in order how a user reaches something, and what the user then sees. Never
write a run of commands with a result to check after each one: that run is a test. Leave out each
exact output, following "Keep the map true" in that reference. When an older feature file checks
such an output, or holds such a run, and it guards something real that no test covers, list it in
the PR description as a check to add to the repo's tests.

Write each map so that an agent who drives it can keep the rules in the skill's "What counts as
proof". Keep "Keep the map true" as you write. Put a fact that holds for every feature in the
skill's `conventions` block, never in a map's Gotchas.

## Upgrade a registry from an older version

An older version of wringer had a gate, fingerprints and `journey run`, and its feature files were
scripts. `build()` fails on a registry written for it, and names what to change.
`bunx wringer-gunshi guide create` prints these steps while the registry cannot load.

1. In the registry, remove each `.shared()`, `.ignore()` and `.gate()` call, and the `entries`,
   `extra`, `paths` and `commands` of each feature. Keep each feature's `name` and `summary`, and
   give it an `area`, following step 11 of [Steps](#steps). Following step 8, remove each repo
   command flag that takes an expected value, and move its check to the repo's tests.
2. In `verify.ts`, remove the `registry` option of `runVerify`.
3. In CI, delete each job or step that runs `bun verify gate`, directly or through a script such as
   `ci:verify-gate`, and delete that script. When the gate job also runs `bun verify lint`, move
   lint into the job that runs the repo's other static checks, following "Wire lint into CI" in the
   `maintain` topic. When the branch's rules require the gate job's check, such as `verify / gate`,
   that check now never reports. Leave the rules alone, and in the PR description, ask the repo
   owner to remove that check by its exact name.
4. Stop each run the older version started: `bun verify down`, or `bun verify detach` on an attach
   target. Every other command refuses with `not-running` until you do.
5. Upgrade the `verify` skill. Run `bunx wringer-gunshi guide maintain`, and do steps 2 to 8 of that
   topic's "Upgrade the template". In its step 3, you move the old skill folder aside, and in its
   step 4, you copy the template into the skill folder. Leave out its last step, which runs `lint`:
   the older feature files fail `lint` until you rewrite them in step 6 here.
6. Rewrite each feature file as a map. Run `bun verify use --target <target>` with the name of the
   launch target, such as `local`: after `detach`, the attach target stays selected, and `up`
   refuses it. Then run `bun verify up`, then `bun verify doctor`, as step 9 of [Steps](#steps)
   says. Then do its steps 10, 11 and 13: survey the app afresh, decide its features and areas, and
   write each map. Leave out step 12: step 5 here copied the template. Move each fact that the old
   maps repeat in their Gotchas, such as how to sign in or a fake clock, into the skill's
   `conventions` block. The older files and the repo's tests are notes, and no check moves to a map
   by rule. List in the PR description each older check that guards something real and has no test.
7. Run `bun verify lint`. Expect: `ok: true`. Then delete the old skill folder that you moved aside
   in step 5, and its line in `.git/info/exclude`.

An agent now records a verdict with `bun verify done --checked '<what it checked>'`, where it ran
`journey run` and a bare `done` before. A verdict that the older version recorded no longer shows in
the report.
