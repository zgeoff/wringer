# list-orders

A client lists every placed order with `GET /api/orders`.

## Journey

1. Place an order, and keep its ID. The action always orders a mug:

   ```bash
   bun verify:shop use --feature list-orders
   ID=$(bun verify:shop action place-order --get id)
   ```

2. List the orders, and check that the list holds the new one:

   ```bash
   bun verify:shop http request --path /api/orders --expect-data '{"status":200}' --get json | grep -F "{\"id\":$ID,\"item\":\"mug\"}"
   ```

## End state

- `http request` returns `data.status` 200.
- The `data.json` of `http request` lists an order whose `id` is the one in the `data.id` of
  `action place-order`, and whose item is `mug`.
