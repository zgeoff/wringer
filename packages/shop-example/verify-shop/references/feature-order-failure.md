# order-failure

When an order fails, the shop page at `/` shows the shopper an error. To make every order fail, the
journey drops the `orders` table from the database of the app that `up` started. It then presses
Place order.

Run this journey after every other one: the table stays dropped until `bun verify:shop up --restart`
starts the app on a new, empty database.

## Journey

1. Drop the orders table:

   ```bash
   bun verify:shop use --feature order-failure
   bun verify:shop db query 'drop table orders' --write
   ```

2. Place an order on the page, and wait for the error:

   ```bash
   bun verify:shop browser goto /
   bun verify:shop browser click --role button --name 'Place order'
   bun verify:shop browser snapshot --until-text 'The order failed'
   bun verify:shop browser screenshot
   ```

   Open the screenshot in the `evidence` of the last command. Expect: the page heading starts with
   "The order failed".

## End state

- The page's heading starts with `The order failed`.
