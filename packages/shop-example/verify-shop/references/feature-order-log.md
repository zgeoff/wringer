# order-log

The app writes one line to its log for each order placed, with the order's ID.

## Sub-features

- placed-line: each stored order writes the line "order <id> placed", once.
- every-way-in: an order placed from the page, through the API or with the MCP tool writes the same
  line.
- failed-order: an order that the API could not store writes no line.

## How a user reaches it

- An operator reads the app's output. A shopper adds a line by pressing "Place order" on the page at
  `/`.

## How to drive it

```wringer
bun verify:shop action place-order
bun verify:shop stream read app
bun verify:shop stream read app --from 0
```

- `action place-order` returns the order's `id`, to look for in the line.
- `stream read app` returns the lines written since `use` last ran, and `--from 0` returns the whole
  log of the run.

## Gotchas

- A line can reach the log a moment after the order is stored. When the line is missing, read the
  log once more before you call it a failure.
- `stream read` keeps no evidence. Quote the line you read in `--checked` of `done`.
- The log's first line is the app's ready line, a JSON object, and no order line.
- The `demo` target has no stream driver, so drive this feature on `local`.
