# Edit the skill

- Write a feature file as a map: the title `# <name>`, a paragraph that says what the feature does,
  then `## Sub-features`, `## How a user reaches it`, `## How to drive it` and `## Gotchas`, in that
  order. Write a fact that holds for every feature, such as that `done` needs a run, in the
  `conventions` block of `SKILL.md` once, never in a map's Gotchas.
- Write each line of a `wringer` block as one whole command, or as a `#` comment. `bun verify lint`
  fails a line with a pipe, a variable, a substitution or a placeholder such as `<id>`, and any
  `bash` block in a feature file. Put a command with a placeholder in inline code.
- Leave `up`, `down`, `done` and `publish` out of a map, except in the map of the feature they
  belong to: the agent runs them around its check.
- Never write a run of commands with a result to check after each one: that run is a test, and it
  goes in the package's tests. `lint` warns with check `script` where a map reads like one: a
  `wringer` block of more than 8 lines, a line with `--expect-data`, or a numbered list.
- When your change adds a feature, add it to the registry with a name, a summary and an area, and
  write its file. After you change the skill, a feature file or the registry, run `bun verify lint`,
  fix each failure, and read each warning.
- After you change the registry, write `references/features.md` with
  `bun verify features --markdown --get markdown > .agents/skills/verify/references/features.md`.
- When `lint` fails with check `template`, run `bun verify guide maintain`, and follow its steps to
  upgrade the skill to the template that `bun verify guide template` points at.
- Follow the skill steps in [AGENTS.md](../../../../AGENTS.md) for each edit, and give their proof
  in the PR.
