# mcp-driver

The mcp driver, `@wringer/mcp`, lists the tools of an MCP server and calls one, and keeps each
result as evidence.

## Sub-features

- tools: `mcp tools` lists the tools of a server, each with its description and whether the target
  lists it as a read.
- call: `mcp call <tool>` calls a tool, with `--args` as a JSON object when the tool takes
  arguments, and returns its `content` and `structuredContent`.
- evidence: each call keeps one file as evidence.
- read-only: on a read-only target, the driver refuses a tool that the target does not list as a
  read.

## How a user reaches it

- An agent runs `bun verify mcp <command>` in a run. The `local` target names one MCP server,
  `shop`. The driver starts it on the first `mcp` command of the run, and stops it when the run
  ends. The server has two tools, and neither takes arguments: `list_orders` and `place_order`.

## How to drive it

```wringer
bun verify mcp tools
bun verify mcp call list_orders
bun verify mcp call place_order
bun verify orders count
```

- `orders count` reads the number of stored orders, to show that `place_order` reached the app.
- With one server on the target, a command needs no `--server`.

## Gotchas

- A tool that fails still returns `ok: true`. Read `isError` in the data of each `mcp call`.
- The target lists `list_orders` as a read and `place_order` as a write. `mcp tools` shows that in
  `inReadTools`.
- The driver starts the MCP server on the first `mcp` command of a run, not at `up`, so that command
  waits for the server to start.
- Only `local` names the server. The `demo` target has no config for the driver, and refuses its
  commands.
