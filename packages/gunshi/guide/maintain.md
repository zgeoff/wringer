# Maintain

Keep lint and the maps true, and upgrade the verify skill

Wire `bun verify lint` into the repo's CI, fix a map when it disagrees with the app, and upgrade the
`verify` skill when `lint` reports an older template.

## Wire lint into CI

`bun verify lint` needs no running app, so it runs in any job that has the repo's dependencies. Add
it to the job that runs the repo's other static checks, as one more step:

```yaml
- run: bun verify lint
```

`lint` fails on a command in the skill that the CLI would refuse, a feature file that is no map, an
index that differs from the registry, and an older template. It passes with a warning of check
`script`, which names a place where a feature file reads like a test.

No CI step reads the verdicts. An agent publishes its report into the PR description, and the
reviewer reads it there.

## Fix a map

A feature's map is its file, `references/feature-<name>.md` in the `verify` skill. When you find a
map wrong, or change its feature, fix the map in the same PR, as "Keep the map true" in the skill's
`references/edit-the-skill.md` says. Then run `bun verify lint`, and check the feature as the
skill's "Check a change" and "What counts as proof" say.

Run `bun verify publish` to replace the report in the PR description.

## Upgrade the template

Upgrade the repo's `verify` skill when `lint` fails with check `template`. The check fails when the
skill's `metadata.wringer-template` holds a version number, or a hash other than the hash of the
installed template.

1. Run `bun verify --help`. Expect: the list of commands. When it stops with an error that names the
   registry, such as a feature with no `area`, the registry is from an older version, and no
   `bun verify` command runs until you fix it. Do steps 1 to 4 of the `create` topic's "Upgrade a
   registry from an older version", then run `bun verify --help` again.
   `bunx wringer-gunshi guide create` prints that topic while the registry cannot load.
2. Run `bun verify guide template`. It names the folder of the template that the installed
   `@wringer/gunshi` ships.
3. Find the path of the repo's `verify` skill folder in the `skill` option of `runVerify` in
   `verify.ts`, such as `.claude/skills/verify/`. Move that folder out of each folder that agents
   load skills from, so they don't load it as a second skill. Those folders include
   `.claude/skills/`, and `.agents/skills/` when `.claude/skills` links there. List the folder's new
   path in `.git/info/exclude`, so git ignores it without a change to `.gitignore`.
4. Copy the template's `verify/` folder to the skill folder path, which no longer exists after
   step 3. `cp -R` into a folder that exists nests the copy inside it.
5. Delete the new skill's `references/feature-add-item.md` and `references/features.md`, the
   template's examples. The example feature fails `lint` unless the repo has a feature of that name.
   From the old skill's `references/`, copy each file that the new skill's `references/` lacks, such
   as each `feature-*.md` file and `features.md`. Keep the template's copy of each file that both
   folders hold. When the old file is the repo's own, not a copy of an older template's file, give
   it a new name, copy it, and fix each link to it.
6. Copy the frontmatter's `name`, `description` and `metadata.wringer-command` from the old
   `SKILL.md` into the new one. Copy the `#` title and each `<!-- repo -->` block too. Fill each
   block that is new in the template, or that has a new name there, from the old skill's matching
   content. When the old skill has a block the new template lacks, such as the `targets`, `commands`
   and `registry` blocks of an older template, move each fact in it that
   `bun verify <command> --help` doesn't give into `conventions`, such as how to start each target
   and which one to check a change on, and drop the rest. For the `conventions` block, find each
   fact in the maps' Gotchas that holds for every feature, such as how to sign in or a fake clock,
   and write it in the block once. From each map, cut only those facts and each exact output,
   following "Keep the map true" in `references/edit-the-skill.md`. Keep every way in, every driving
   step and every note on a path that can't be driven: an agent drives the feature from the trimmed
   map alone.
7. In the lockfile's git history, find the `@wringer/gunshi` version the repo used before this
   upgrade. Read the release notes of each later version on
   <https://github.com/zgeoff/wringer/releases>, and make each change they list to the
   `<!-- repo -->` blocks, `verify.ts` and the registry. Then, from each repo command, remove each
   flag that takes an expected value and fails on a mismatch, such as `--count`, and move its check
   to the repo's tests. Never use such a flag in a map.
8. Write the repo's index of features, `references/features.md`, from the registry, after the
   registry edits of steps 1 and 7:
   `bun verify features --markdown --get markdown > <skill folder>/references/features.md`. A skill
   from an older template keeps this list in `SKILL.md`, between `wringer:features` markers. Leave
   that list behind: the new `SKILL.md` has no place for it.
9. Run `bun verify lint`. Expect: `ok: true`. When it fails, fix each failure in `data.failures`,
   with the old skill beside you, and run it again. When it fails a feature file with check
   `feature-file` for its sections, the file is from a version whose feature files were scripts.
   Rewrite each such file as a map: do step 6 of the `create` topic's "Upgrade a registry from an
   older version", and no other step of that list. Once `lint` passes, delete the old skill and its
   line in `.git/info/exclude`.
