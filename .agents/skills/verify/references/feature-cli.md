# cli

The CLI parses the command line and prints each command's result: a JSON envelope, text with
`--human`, or one short line with `--brief`.

## Journey

1. Print the feature table, and check that it lists this feature:

   ```bash
   bun verify use --feature cli
   bun verify features --markdown --get markdown | grep -F '| cli '
   ```

2. Print a command's help, and its result as text and as one short line:

   ```bash
   bun verify orders count --help
   HUMAN=$(bun verify orders count --human)
   [[ "$HUMAN" != '{'* ]]
   bun verify orders count --brief | grep -E '^orders\.count ok=true'
   ```

## End state

- `features --markdown` returns a `data.markdown` table with one row for each feature in the feature
  table of [SKILL.md](../SKILL.md).
- `orders count --help` prints the command's flags and exits 0.
- `orders count --human` prints text, not JSON.
- `orders count --brief` prints one line that starts `orders.count ok=true`.
