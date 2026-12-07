# place-order

A shopper places an order from the shop page. The page shows the new order's ID, and the order joins
the list the orders API returns.

## Sub-features

- place-from-page: the Place order button creates an order, and the heading reads "Order <id>
  placed".
- order-count: each order placed adds one to the count of stored orders.
- place-again: the button stays on the page, and each press places one more order.

## How a user reaches it

- Open the shop page at `/`, and press the button named "Place order".

## How to drive it

```wringer
bun verify:shop browser goto /
bun verify:shop browser click --role button --name 'Place order'
bun verify:shop browser snapshot --until-text placed
bun verify:shop orders count
```

- Read the count before and after an order with `orders count`: the page alone doesn't show that the
  order was stored.
- `browser screenshot` keeps a picture of the page as evidence.

## Gotchas

- The heading holds a new order ID each time. Wait for the word "placed", never for a whole heading.
- The page keeps no state. After `browser goto /` loads it again, the heading reads "Shop", and the
  order stays stored.
- `--until-text` matches case: the heading has "placed", and the button has "Place".
