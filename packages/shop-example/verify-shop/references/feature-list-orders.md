# list-orders

A client lists every placed order through the orders API. Each order has an ID and an item.

## Sub-features

- list: `GET /api/orders` answers with a JSON list of the orders, oldest first, each with an `id`
  and an `item`.
- empty-list: before any order is placed, the list is empty.
- new-order: an order placed through the page, the API or the MCP tool joins the end of the list.
- unknown-path: any other path under `/api/` answers that it was not found.

## How a user reaches it

- Send `GET /api/orders` to the app. The shop's terminal screen and its `list_orders` MCP tool read
  the same list.

## How to drive it

```wringer
bun verify:shop http request --path /api/orders
bun verify:shop action place-order
bun verify:shop orders count
```

- `action place-order` sends `POST /api/orders`, the request that the page's button sends, and
  returns the new order's `id`.
- `orders count` reads the number of stored orders from the database, so you can compare it with the
  length of the list. The `demo` target has no database driver, so it refuses this command.
- `http request` keeps each response as evidence.

## Gotchas

None.
