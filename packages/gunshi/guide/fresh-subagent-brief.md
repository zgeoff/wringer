# Fresh subagent brief

The brief to send a fresh subagent that checks a change with the verify skill

Send the brief below to a new general-purpose subagent, after you made the small change that the
`prove` topic asks for. Never use a fork: a fork carries your context, and the subagent must know
only what the repo's `verify` skill tells it. Fill in the three placeholders, and add nothing else.
A fact you add about the app, the CLI or the feature hides a gap in the skill or the map.

- `<repo root>`: the absolute path of the repo.
- `<skill path>`: the absolute path of the `SKILL.md` of the repo's `verify` skill.
- `<change>`: what you changed, as a user would see it, in one sentence, and the files you changed.
  Leave out the feature's name: the subagent finds it in the index.

```text
Load the skill at <skill path> and read it whole. It tells you how to check a change to this
repo's app with its verify CLI.

Someone changed the app: <change>. The change is in the working tree, and is not committed.

Your task: check that change as the skill's "Check a change" says, up to and including the
`report` step. Find the feature in the skill's index, read its map, drive what the change
touches, and record a verdict with the CLI's `done` command. Then stop the app with the command
the skill gives. Do not push, and do not publish.

- Use only what the skill says and what the CLI prints, `--help` included. Read no source code
  beyond the files the change names.
- Run every command from the repo root, <repo root>.
- Leave the app's code, the skill and its feature files unchanged. Report what you would fix.

Reply with:
1. Each feature you checked, and how the index led you to it.
2. Each command you ran, with its exit code.
3. The `ok`, `warnings`, `data.verdict.checked` and `data.verdict.notReached` fields of the JSON
   that `done` printed.
4. Each place where the skill or a map left you to guess, was wrong, or sent you to the source:
   the file and line, what you needed, and what you did instead. Write "none" when there was
   none.
```

The proof passes when the subagent found the feature in the index, drove what the change touches,
recorded a verdict with its claim, and named no gap in the skill or the map. A place where a map
differs from the app only because of your change is no gap: you undo the change after the proof, so
leave the map as it is there.

Read its commands against the rules the skill gives for a check:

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

When the subagent broke one of them and named no gap, the skill let it: treat that as a gap in the
skill. When the subagent names a gap in a map, fix the map to describe the app without your change,
as the skill's rules for a map say:

- When a map disagrees with the app, fix the map in the same pull request.
- When a change adds or changes behaviour, update the map in the same pull request.
- Keep a map at the level of behaviour, and short enough to drive without reading the source.
- Split a file when one of its sections needs its own preconditions.

After a fix to the `verify` skill, a map, or the CLI when its help or an error caused the gap, send
the same brief to a new subagent. When `done` fails or warns and the subagent names no gap, find the
cause before you change the skill: the app or the registry may be wrong.
