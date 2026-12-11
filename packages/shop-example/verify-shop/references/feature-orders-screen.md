# orders-screen

The shop's terminal screen lists the placed orders, and reads them again when its user presses `r`.

## Sub-features

- order-rows: under the title "Shop orders", the screen shows one row for each order, with its ID
  and its item.
- refresh: `r` reads the orders again, redraws the rows, and updates the line "Refreshes:".
- quit: `q` ends the program.

## How a user reaches it

- Start the program that the `local` target names `tui`, then press `r` or `q`. The last line of the
  screen names both keys.

## How to drive it

```wringer
bun verify:shop terminal start tui
bun verify:shop terminal wait --text 'Shop orders'
bun verify:shop terminal press r
bun verify:shop terminal wait --text 'Refreshes: 1'
bun verify:shop terminal screen
bun verify:shop terminal press q
bun verify:shop terminal list
```

- `terminal screen` prints the screen as text and keeps it as evidence. `--brief` cuts the screen at
  200 characters, so read the whole screen with `terminal screen --get text`. `terminal wait`
  returns the screen too, once the text shows.
- `terminal list` shows whether each session still runs, and the exit code of one that ended.
  `terminal stop` ends a session you leave running.
- Place an order with `action place-order` while the screen is open, to see what a refresh changes.

## Gotchas

- The screen reads the orders only when it starts and on `r`. An order placed since then shows after
  the next `r`.
- The driver numbers the sessions of a run, ended ones too: `tui-1`, then `tui-2`. When more than
  one runs, name one with `--session`. Once `q` ends every session, a command without `--session`
  reads the session started last.
- A redraw can land a moment after `terminal press` returns. Use `terminal wait` for the text you
  expect before you read the screen.
