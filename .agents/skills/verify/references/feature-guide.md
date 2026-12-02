# guide

`bun verify guide` lists the topics of the guide for adding a verify CLI to a repo, and
`bun verify guide <topic>` prints one topic.

`journey run` needs `bun verify up` and `bun verify doctor` first, as for every feature, even though
the `guide` command never touches the app. `done` counts only the `guide` commands that passed.

## Journey

1. Ask for a topic the guide lacks, and check that it fails with a usage error whose hint lists the
   topics. `|| CODE=$?` keeps the journey going past the failure it expects:

   ```bash
   bun verify use --feature guide
   CODE=0
   NOPE=$(bun verify guide nope) || CODE=$?
   [ "$CODE" -eq 2 ]
   [[ "$NOPE" == *'"code":"usage"'* && "$NOPE" == *'create'* ]]
   ```

2. List the topics, and print one:

   ```bash
   bun verify guide --get topics | grep -F '"name":"create"'
   VERSION=$(bun verify guide create --expect-data '{"topic":"create"}' --get version)
   grep -F "\"version\": \"$VERSION\"" packages/gunshi/package.json
   ```

## End state

- `guide nope` exits 2 with `error.code` `usage`, and its `error.hint` lists the topics.
- `guide` returns `data.topics`, a list that holds `create`.
- `guide create` returns `data.topic` `create`, the topic's `data.text`, and `data.version`, the
  version of the installed `@wringer/gunshi`.
