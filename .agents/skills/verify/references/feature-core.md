# core

The core runs the app, keeps each run and the evidence of each command, and reports each verdict.

## Journey

1. Check the run's status:

   ```bash
   bun verify use --feature core
   bun verify status --expect-data '{"target":"local","doctor":"passed","feature":"core"}'
   ```

2. Place an order, and look at the evidence it kept:

   ```bash
   bun verify action place-order
   ```

   Open the file in the `evidence` of the command. Expect: it holds the request that placed the
   order.

3. Count the orders:

   ```bash
   ORDERS=$(bun verify orders count --get orders)
   [ "$ORDERS" -ge 1 ]
   ```

## End state

- `status` shows a run on `local` with the doctor passed and the feature set to `core`.
- `action place-order` lists an evidence file in `evidence`, and the file exists under `.wringer/`.
- `orders count` returns `data.orders` of at least 1.
