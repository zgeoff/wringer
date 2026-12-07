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

A feature's map is its file, `references/feature-<name>.md` in the `verify` skill. Fix it in the PR
that finds it wrong, or that changes its feature:

- When a map disagrees with the app, fix the map in the same pull request.
- When a change adds or changes behaviour, update the map in the same pull request.
- Keep a map at the level of behaviour, and short enough to drive without reading the source.
- Split a file when one of its sections needs its own preconditions.

Then run `bun verify lint`, and follow the `verify` skill's "Check a change" for that feature. The
check keeps the skill's rules:

- Drive the path a user takes. Use a query command to read state before and after that path, and
  never to make the change the user would make.
- Run `use --feature` before you drive a feature, so that its commands and evidence count towards
  its verdict.
- Run `doctor` before you drive, and act on its warnings.
- Cover each way in, and each of the success, cancel, error, empty and reload paths that the change
  can affect.
- Check an effect beyond the page, such as a stored row, a log line or a response.
- When a path can't be reached, name it in `done`, say what blocks it, and drive the closest path
  that can.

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
3. Move the repo's `verify` skill folder to a folder outside `.claude/skills/`, so it doesn't load
   as a second skill. The skill folder is the path that the `skill` option of `runVerify` in
   `verify.ts` names, such as `.claude/skills/verify/`. List the new folder in `.git/info/exclude`,
   so git ignores it without a change to `.gitignore`.
4. Copy the template's `verify/` folder to the skill folder path, which no longer exists after
   step 3. `cp -R` into a folder that exists nests the copy inside it.
5. Delete the new skill's `references/feature-add-item.md` and `references/features.md`, the
   template's examples. The example feature fails `lint` unless the repo has a feature of that name.
   From the old skill's `references/`, copy each file that the new skill's `references/` lacks, such
   as each `feature-*.md` file and `features.md`. Keep the template's copy of each file that both
   folders hold. When the old file is the repo's own, not a copy of an older template's file, give
   it a new name, copy it, and fix each link to it.
6. Copy the frontmatter's `name`, `description` and `metadata.wringer-command` from the old
   `SKILL.md` into the new one. Copy the `#` title and each `<!-- repo -->` block too. When the new
   template renames or adds a block, fill it from the old skill's matching content.
7. In the lockfile's git history, find the `@wringer/gunshi` version from before the bump. Read the
   release notes of each later version on <https://github.com/zgeoff/wringer/releases>. Apply what
   they ask of the `<!-- repo -->` blocks, `verify.ts` and the registry.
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
