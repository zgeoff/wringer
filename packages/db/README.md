<div align="center">
  <h1>@wringer/db</h1>

  <p>
    <a href="https://www.npmjs.com/package/@wringer/db"><img src="https://img.shields.io/npm/v/@wringer/db" alt="npm version"></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  </p>
</div>

**db** lets your agent query your app's SQLite or Postgres database, and refuses writes it didn't
ask for.

## Install

```bash
bun add @wringer/core @wringer/db
```

The package runs on [Bun](https://bun.sh) 1.3 or newer.

## Usage

```ts
import { createWringer, local, ssh } from '@wringer/core';
import { db } from '@wringer/db';

export const registry = createWringer({ name: 'shop' })
  .use(db({}))
  .target('local', {
    mode: 'attach',
    access: 'read-write',
    host: local(),
    drivers: { db: () => ({ via: 'sql', adapter: 'sqlite', url: '/srv/shop/shop.db' }) },
  })
  .target('prod', {
    mode: 'attach',
    access: 'read-only',
    host: ssh({ destination: 'deploy@shop.example' }),
    drivers: { db: () => ({ via: 'exec', dialect: 'postgres', database: 'shop' }) },
  })
  .build();
```

Once `attach` (or `up` on a launch target) starts a run and `doctor` passes, query the database from
the CLI:

```bash
bun verify db query "select count(*) as n from orders"
bun verify db query "delete from carts where id = 7" --write
bun verify db query "select status from jobs" --wait-ms 10000 \
  --expect-data '{"rows":[{"status":"done"}]}'
```

Or from an action:

```ts
const { rows } = await ctx.drivers.db.query({
  sql: 'select * from orders where id = ?',
  params: [7],
});
```

## Features

- **[Two connections](../../docs/reference/db-driver.md#connections):** connect from the CLI with
  `via: 'sql'`, or run `sqlite3` or `psql` on the target's host with `via: 'exec'`.
- **[Safe reads](../../docs/reference/db-driver.md#reads-and-writes):** a read runs read-only in the
  database, and a statement that writes without `--write` fails.
- **Read-only targets:** a read-only target refuses each write unless `readOnly.allow` lists it.
- **[Plain results](../../docs/reference/db-driver.md#results):** every query returns
  `{ columns, rows, rowCount }`.

## Documentation

Read [the db driver](../../docs/reference/db-driver.md) for each connection's limits and how it
tells a read from a write.
