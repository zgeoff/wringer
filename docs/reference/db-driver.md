# The db driver

Connect from the CLI or run a database client on the target's host. Choose based on where you can
reach the database and which results you need. If a write times out, check the database before
trying again. See the [package README](../../packages/db/README.md) for registry examples.

## Connections

- Use `via: 'sql'` to bind parameters or run Postgres reads that need `SHOW` or `EXPLAIN`. Run the
  CLI where it can reach the SQLite file or Postgres server.
- Use `via: 'exec'` from the target host or a container if you can run the statement and get the
  results you need. For Postgres, keep the CLI and database server clocks in sync because the
  server uses its own clock to calculate the time left. See
  [deadlines and cancellation](../architecture/deadlines-and-cancellation.md#processes-and-databases).

## Results

Use `via: 'sql'` to get rows from a Postgres write with `RETURNING`. With `via: 'exec'`, you get at
most an affected row count, and only if the `psql` command tag includes one.

## Reads and writes

You get exit code `2` (`usage`) for a statement error such as a unique constraint violation, even
for a declared write. If the database refuses a declared write because the database or transaction
is read-only, you get exit code `4` (`environment`). Wringer checks the target's
[access policy](../architecture/target-access.md#driver-calls) before sending a write.

## Check whether a timed-out write committed

You can't tell from a timeout whether a write committed. Direct SQLite writes run to completion once
the statement starts. A client launched through `docker exec` can keep running inside the container
after the host stops waiting. If you retry while the original write is still running or after it
committed, you can duplicate the write's effects.

1. Read from the database that received the write, such as the Postgres primary. Look for a change
   that identifies the operation, such as a row with a unique request ID.
2. If you find the change, treat the write as committed. If you find no change, wait for the
   original write to finish or stop, then check again.
3. Retry only if you know the original write stopped without committing or the retry cannot
   duplicate the write's effects.
