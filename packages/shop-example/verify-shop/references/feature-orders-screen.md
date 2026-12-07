# orders-screen

The shop's terminal screen lists the placed orders, and reads them again when its user presses `r`.

## Sub-features

- order-rows: under the title "Shop orders", the screen shows one row for each order, with its ID
  and its item.
- refresh: `r` reads the orders again, redraws the rows, and adds one to the count after
  "Refreshes:".
- quit: `q` ends the program with exit code 0.

## How a user reaches it

- Start the program that the `local` target names `tui`, then press `r` or `q`. The last line of the
  screen names both keys.

## How to drive it

```wringer
bun verify:shop terminal start tui
bun verify:shop terminal wait --text 'Shop orders'
bun verify:shop terminal press r
bun verify:shop terminal screen
bun verify:shop terminal press q
bun verify:shop terminal list
```

- `terminal screen` prints the screen as text and keeps it as evidence. `terminal wait` returns the
  screen too, once the text shows.
- `terminal list` shows whether each session still runs, and the exit code of one that ended.
  `terminal stop` ends a session you leave running.
- Place an order with `action place-order` while the screen is open, to see what a refresh changes.

## Gotchas

- The screen reads the orders only when it starts and on `r`. An order placed since then shows after
  the next `r`.
- The driver numbers the sessions of a run, ended ones too: `tui-1`, then `tui-2`. When more than
  one runs, name one with `--session`.
- A redraw can land a moment after `terminal press` returns. Use `terminal wait` for the text you
  expect before you read the screen.
- Only `local` names the program, so drive this feature on `local`.
