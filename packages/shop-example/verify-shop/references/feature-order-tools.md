# order-tools

An MCP client lists the orders and places an order through the two tools of the shop's MCP server.

## Sub-features

- list-tool: `list_orders` returns every order in `structuredContent.orders`, and a line of text
  that says how many there are.
- place-tool: `place_order` places one order for a mug, and returns its ID in
  `structuredContent.id`.
- read-tools: the target lists `list_orders` as a read, and `place_order` as a write.

## How a user reaches it

- Connect an MCP client to the server named `shop`, and call a tool. Neither tool takes arguments.
  The CLI starts the server on the first `mcp` command of a run, and stops it when the run ends.

## How to drive it

```wringer
bun verify:shop mcp tools
bun verify:shop mcp call place_order
bun verify:shop mcp call list_orders
```

- `mcp tools` lists both tools, with `inReadTools` true for a tool the target lists as a read.
- `mcp call` keeps each result as evidence.
- Call `list_orders` after `place_order`, and find the new ID in its list: the tool's answer alone
  doesn't show that the order was stored.

## Gotchas

- A tool that fails still returns `ok: true`. Read `isError` in the data of each `mcp call`.
- `bun verify:shop up` starts no MCP server, so the first `mcp` command of a run waits for the
  server to start.
