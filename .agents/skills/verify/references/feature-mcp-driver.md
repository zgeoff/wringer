# mcp-driver

The mcp driver, `@wringer/mcp`, calls the tools of the shop's MCP server. `bun verify up` starts the
shop app and the MCP server, so you start nothing yourself. The server has two tools, and neither
takes arguments:

- `list_orders` lists the shop's orders.
- `place_order` places one order for a `mug`.

Before each pass of the journey, run `bun verify up --restart` and `bun verify doctor`. The restart
empties the orders table, so the first `list_orders` returns no orders and the next order gets the
`id` 1.

Each command names no server. On a target with more than one server, add `--server <name>`. A tool
that fails still returns `ok: true`, so each call checks `isError`.

## Journey

1. List the tools. `inReadTools` is true when the target's config lists the tool in `readTools`, the
   tools a read-only target allows:

   ```bash
   bun verify use --feature mcp-driver
   bun verify mcp tools --expect-data '{"server":"shop","tools":[{"name":"list_orders","inReadTools":true},{"name":"place_order","inReadTools":false}]}'
   ```

2. List the orders, place one, and list them again:

   ```bash
   bun verify mcp call list_orders --expect-data '{"isError":false,"structuredContent":{"orders":[]}}'
   bun verify mcp call place_order --expect-data '{"isError":false,"structuredContent":{"id":1}}'
   bun verify mcp call list_orders --expect-data '{"isError":false,"structuredContent":{"orders":[{"id":1,"item":"mug"}]}}'
   ```

   Open the file in the first command's `evidence`. Expect: its name ends in
   `call-list_orders.json`.

## End state

- `mcp tools` returns `server: "shop"` and exactly two tools, `list_orders` with `inReadTools: true`
  and `place_order` with `inReadTools: false`.
- The first `mcp call list_orders` returns no orders, and keeps one evidence file.
- `mcp call place_order` returns the order `id` 1, and the second `list_orders` returns that order,
  a `mug`.
