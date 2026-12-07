# order-failure

When the orders API can't store an order, the shop page tells the shopper that the order failed.

## Sub-features

- failure-heading: after a failed order, the heading reads "The order failed: <reason>", with the
  reason the API gave.
- nothing-logged: a failed order writes no line to the app's log.
- try-again: the Place order button stays on the page after a failure.

## How a user reaches it

- Open the shop page at `/`, and press the button named "Place order" while the orders API fails.

## How to drive it

```wringer
bun verify:shop db query 'drop table orders' --write
bun verify:shop browser goto /
bun verify:shop browser click --role button --name 'Place order'
bun verify:shop browser snapshot --until-text 'The order failed'
bun verify:shop stream read app --from 0
```

- No press of a button makes an order fail. Dropping the `orders` table is the closest path: the API
  then answers each order with a server error.
- `stream read app --from 0` returns the whole log of the run, to show that the failed order wrote
  no line.

## Gotchas

- Drive this feature after every other one. The table stays dropped, and the orders API fails for
  the list too, until `bun verify:shop up --restart` starts the app on a new, empty database. Run
  `bun verify:shop doctor` after the restart.
- The reason after the colon comes from the API. Wait for "The order failed", never for a whole
  heading.
- The `demo` target has no database driver, so drive this feature on `local`.
