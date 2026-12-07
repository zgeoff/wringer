# browser-driver

The browser driver opens the shop page in a real browser and reads it as an accessibility tree.

## Journey

1. Open the shop page, and wait for its Place order button:

   ```bash
   bun verify use --feature browser-driver
   bun verify browser goto /
   bun verify browser snapshot --until-text 'Place order'
   ```

2. Hover over the button. The page shows `Place order` once, so `--text` finds one element:

   ```bash
   bun verify browser hover --text 'Place order' --expect-data '{"title":"Shop"}'
   ```

3. Press the button, and wait for the order. `--until-text` counts case:

   ```bash
   bun verify browser click --role button --name 'Place order'
   bun verify browser snapshot --until-text placed
   bun verify browser screenshot
   ```

   Open the screenshot in the `evidence` of the last command. Expect: the page shows the heading
   "Order <id> placed", with an order ID in place of <id>.

## End state

- The first snapshot holds a button named `Place order`.
- The last snapshot holds a heading `Order <id> placed`, with any order ID in place of `<id>`.
