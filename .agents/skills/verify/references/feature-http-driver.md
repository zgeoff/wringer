# http-driver

The http driver sends requests to the shop and keeps each response as evidence.

## Journey

1. List the orders, place one, and list them again. `tr` counts the orders by their opening braces:

   ```bash
   bun verify use --feature http-driver
   BEFORE=$(bun verify http request --path /api/orders --expect-data '{"status":200}' --get json | tr -cd '{' | wc -c)
   bun verify action place-order
   AFTER=$(bun verify http request --path /api/orders --expect-data '{"status":200}' --get json | tr -cd '{' | wc -c)
   [ "$AFTER" -eq $((BEFORE + 1)) ]
   ```

## End state

- Each `http request` returns `data.status` 200 and a `data.json` list of orders.
- The second list is one entry longer than the first.
