# Maintain

Keep lint and the journeys true, and upgrade the verify skill

Wire `bun verify lint` into the repo's CI, fix a journey when its feature changes, and upgrade the
`verify` skill when `lint` reports an older template.

## Wire lint into CI

`bun verify lint` needs no running app, so it runs in any job that has the repo's dependencies. Add
it to the job that runs the repo's other static checks, as one more step:

```yaml
- run: bun verify lint
```

No CI step reads the verdicts. An agent publishes its report into the PR description, and the
reviewer reads it there.

## Fix a drifted journey

A journey breaks when a change to its feature, such as a renamed button, makes a command of its
journey fail, or leaves the app different from the end state the journey expects. Fix the feature's
journey in the feature's `references/feature-<name>.md` in the `verify` skill, in the same PR. Then
follow the `verify` skill's "Check a change" for that feature. Run `bun verify publish` to replace
the report in the PR description.

## Upgrade the template

Upgrade the repo's `verify` skill when `lint` fails with check `template`. The check fails when the
skill's `metadata.wringer-template` holds a version number, or a hash other than the hash of the
installed template.

1. Run `bun verify guide template`. It names the folder of the template that the installed
   `@wringer/gunshi` ships.
2. Move the repo's `verify` skill folder to a folder outside `.claude/skills/`, so it doesn't load
   as a second skill. The skill folder is the path that the `skill` option of `runVerify` in
   `verify.ts` names, such as `.claude/skills/verify/`. List the new folder in `.git/info/exclude`,
   so git ignores it without a change to `.gitignore`.
3. Copy the template's `verify/` folder to the skill folder path, which no longer exists after
   step 2. `cp -R` into a folder that exists nests the copy inside it.
4. Delete the new skill's `references/feature-add-item.md` and `references/features.md`, the
   template's examples. The example feature fails `lint` unless the repo has a feature of that name.
   From the old skill's `references/`, copy each file that the new skill's `references/` lacks, such
   as each `feature-*.md` file and `features.md`. Keep the template's copy of each file that both
   folders hold. When the old file is the repo's own, not a copy of an older template's file, give
   it a new name, copy it, and fix each link to it.
5. Copy the frontmatter's `name`, `description` and `metadata.wringer-command` from the old
   `SKILL.md` into the new one. Copy the `#` title and each `<!-- repo -->` block too. When the new
   template renames or adds a block, fill it from the old skill's matching content.
6. In the lockfile's git history, find the `@wringer/gunshi` version from before the bump. Read the
   release notes of each later version on <https://github.com/zgeoff/wringer/releases>. Apply what
   they ask of the `<!-- repo -->` blocks, `verify.ts` and the registry.
7. Write the repo's features file, `references/features.md`, from the registry, after the registry
   edits of step 6:
   `bun verify features --markdown --get markdown > <skill folder>/references/features.md`. A skill
   from an older template keeps this table in `SKILL.md`, between `wringer:features` markers. Leave
   that table behind: the new `SKILL.md` has no place for it.
8. Run `bun verify lint`. Expect: `ok: true`. When it fails, fix each failure in `data.failures`,
   with the old skill beside you, and run it again. Once it passes, delete the old skill and its
   line in `.git/info/exclude`.
