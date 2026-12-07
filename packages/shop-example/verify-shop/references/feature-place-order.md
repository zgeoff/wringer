# place-order

A shopper places an order from the shop page at `/`, by pressing Place order.

## Journey

1. Count the orders:

   ```bash
   bun verify:shop use --feature place-order
   BEFORE=$(bun verify:shop orders count --get orders)
   ```

2. Place an order on the page, and wait for the order's heading:

   ```bash
   bun verify:shop browser goto /
   bun verify:shop browser click --role button --name 'Place order'
   bun verify:shop browser snapshot --until-text placed
   bun verify:shop browser screenshot
   ```

   Open the screenshot in the `evidence` of the last command. Expect: the page heading reads "Order
   <id> placed", with an order ID in place of <id>.

3. Count the orders again:

   ```bash
   bun verify:shop orders count --expect-data "{\"orders\":$((BEFORE + 1))}"
   ```

## End state

- The page's heading reads `Order <id> placed`, with any order ID in place of `<id>`.
- The second `orders count` returns one more order than the first.
