# Create

Write the verify CLI, its registry and the repo's verify skill

Add the verify CLI, its
[registry](https://github.com/zgeoff/wringer/blob/main/docs/reference/terms.md#registry) and the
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
3. Copy `verify.ts` and `create-verify-registry.ts` from the template (`bun verify guide template`
   names its folder) into `scripts/verify/`. Add `"verify": "bun scripts/verify/verify.ts"` to the
   `scripts` of `package.json`. Expect: `bun verify --help` lists the template's commands.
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
7. Write an action with `.action` for each setup step a journey needs and a user can't do quickly in
   the app, such as seeding a record. The CLI runs it as `bun verify action <name>`.
8. Write a repo command with `.command` for a read that a journey checks, such as a count. Give it
   `effect: 'read'`: a command without one is a write, and a read-only target refuses each write.
9. Write a doctor check with `.check` for each thing that must hold before a journey means anything,
   such as an API that answers. When a check holds only on some targets, list them in its `targets`;
   the doctor reports it as `skipped` on the rest. Then run `bun verify up`, then
   `bun verify doctor`. Expect: `data.passed: true`. Run `bun verify down`.
10. Write 3 to 5 features with `.feature`, each with a `name` and a one-line `summary`. Pick the
    journeys users take most, from the app's routes and its README. Then run `bun verify features`.
    Expect: each feature, with its summary and the path of its file.
11. Copy `verify/` from the template to `.claude/skills/verify/`. Rewrite the frontmatter's `name`
    and `description` and the `#` title for the app. Set `metadata.wringer-command` to the command
    that runs the script, `bun verify` by default. Rewrite each `<!-- repo: <part> -->` block:
    - `targets`: one row per target, with the command that starts a run, and what to do on a
      refusal.
    - `commands`: what `--help` can't say about the actions and repo commands, such as the order to
      run them in. A copy of `--help` goes stale.
    - `registry`: the path of the registry file.

    Then delete `references/feature-add-item.md` and write one `references/feature-<name>.md` per
    feature, in the template's form: what it does, how a user reaches it, a `## Journey` section
    whose first `bash` block starts with `bun verify use --feature <name>`, and a `## End state`
    section. Write the journey as numbered steps that an agent runs by hand, as the template's
    `references/edit-the-skill.md` says: a check flag or a bash test for each value, a `--get`
    variable for each value a later command takes, and what to look for in each screenshot. Last,
    run
    `bun verify features --markdown --get markdown > .claude/skills/verify/references/features.md`
    to replace the template's example `references/features.md` with the repo's features.

12. Run `bun verify lint`. Expect: `ok: true`, and an empty `data.failures`.
13. Run `bun verify --help`, then `bun verify <group> --help` for each group it lists, such as
    `action`. Expect: every action and repo command, each marked `[read]` or `[write]`.

## Upgrade a registry from a version with the gate

A version of wringer before this one had a gate, fingerprints and `journey run`. `build()` fails on
a registry written for it, and names what to remove. `bunx wringer-gunshi guide create` prints these
steps while the registry cannot load.

1. In the registry, remove each `.shared()`, `.ignore()` and `.gate()` call, and the `entries`,
   `extra`, `paths` and `commands` of each feature. Keep each feature's `name` and `summary`.
2. In `verify.ts`, remove the `registry` option of `runVerify`.
3. In CI, remove each step that runs `bun verify gate`, and the required check of that name in the
   branch's rules. Keep the `bun verify lint` step.
4. In each feature file, remove each `bun verify judge` line, and say in the step's prose what to
   look for. Keep `## Journey` and `## End state`.
5. Upgrade the `verify` skill, as the `maintain` topic's "Upgrade the template" says.
6. Run `bun verify lint`. Expect: `ok: true`.
7. Stop each run the older version started: `bun verify down`, or `bun verify detach` on an attach
   target. Every other command refuses with `not-running` until you do.

An agent now records a verdict with `bun verify done --checked '<what it checked>'`, where it ran
`journey run` and a bare `done` before. A verdict that the older version recorded no longer shows in
the report.
