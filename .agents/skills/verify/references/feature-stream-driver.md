# stream-driver

The stream driver, `@wringer/stream`, records what the app prints for the whole run, and returns the
lines an agent has not read yet.

## Sub-features

- read: `stream read <name>` returns the records of a stream, each with the time and the line, and
  the cursor after the last one.
- cursor: a read starts at the cursor that `use` last marked. Every envelope shows each stream's
  cursor in `cursors`.
- from: `--from <cursor>` starts the read at a cursor you give, and `--from 0` returns the whole
  stream.
- more: `--max-bytes` caps a read, and `more: true` says that the stream holds more.

## How a user reaches it

- An agent runs `bun verify stream read app` in a run. `app` is the stream of the launched app's
  output. The shop example prints one line, "order <id> placed", for each order.

## How to drive it

```wringer
bun verify use --feature stream-driver
bun verify action place-order
bun verify stream read app
bun verify stream read app --from 0
```

- `use` marks the cursor, so the first `stream read app` returns only the line of the order placed
  after it.
- `action place-order` returns the order's `id`, to look for in the line.

## Gotchas

- A line can reach the stream a moment after the action returns. When the line is missing, read once
  more before you call it a failure.
- `stream read` keeps no evidence. Quote the line you read in `--checked` of `done`.
- The first record of `--from 0` is the app's ready line, a JSON object.
