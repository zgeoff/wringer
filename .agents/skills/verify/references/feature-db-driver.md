# db-driver

The db driver, `@wringer/db`, runs one SQL statement on the app's database and returns the rows.

## Sub-features

- read: `db query` runs a statement that reads, and returns `columns`, `rows` and `rowCount`.
- write: a statement that writes runs only with `--write`. Without the flag, the driver refuses it.
- wait: with `--wait-ms` and `--expect-data`, the driver runs a read again until the rows match or
  the wait runs out.
- read-only: on a read-only target, the driver refuses `--write`, with `read-only`.

## How a user reaches it

- An agent runs `bun verify db query '<sql>'` in a run on a target that gives the driver a database.
  The shop example keeps its orders in the table `orders`, with the columns `id` and `item`, in a
  SQLite file in the run's folder.

## How to drive it

```wringer
bun verify db query 'select id, item from orders order by id'
bun verify db query 'select count(*) as orders from orders'
bun verify action place-order
bun verify db query "select exists(select 1 from orders where item = 'mug') as placed" --wait-ms 2000 --expect-data '{"rows":[{"placed":1}]}'
bun verify db query "insert into orders (item) values ('mug')" --write
```

- `action place-order` adds a row through the app, to show that a later read returns it. The read
  with `--wait-ms` runs again until the table holds a mug.
- `bun verify orders count` is a repo command built on the driver's client. It returns the same
  count in `data.orders`.

## Gotchas

- A row you insert with `--write` is an order like any other: the shop's API, terminal screen and
  MCP tools list it, and `orders count` counts it. The shop page lists no orders. Name in `done`
  each row you leave behind.
- The shop example uses SQLite. Name a change to the Postgres path in `--not-reached`, and run its
  tests with `bun run test:docker`.
