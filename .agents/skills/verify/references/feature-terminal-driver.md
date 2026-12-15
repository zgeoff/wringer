# terminal-driver

The terminal driver, `@wringer/terminal`, runs a text program in a pseudo-terminal, sends it keys,
and reads its screen.

## Sub-features

- start-and-stop: `terminal start <program>` starts a program the target names and prints its
  session, and `terminal stop` ends it and prints its exit code.
- wait: `terminal wait` returns the screen once it shows `--text` or matches `--regex`, with the row
  and column of the match.
- keys: `terminal press` sends named keys in order, and `terminal type` sends text.
- screen: `terminal screen` prints the screen as text, with the cursor, and keeps it as evidence.
- sessions: `terminal list` shows each session of the run, whether it runs, and its exit code.

## How a user reaches it

- An agent runs `bun verify terminal <command>` in a run. The `local` target names one program,
  `tui`: the shop's screen, which lists the orders under the title "Shop orders", reads them again
  on `r`, and quits on `q`.

## How to drive it

```wringer
bun verify terminal start tui
bun verify terminal wait --text 'Shop orders'
bun verify action place-order
bun verify terminal press r
bun verify terminal wait --text mug
bun verify terminal screen
bun verify terminal stop
bun verify terminal list
```

- `action place-order` returns the order's `id`. The screen shows the order only after `press r`, in
  a row that holds the ID, two spaces, and `mug`.
- When the run held an order before this one, `mug` shows before the refresh. Wait for the new row
  then, with `--text '<id>  mug'`.
- Open the `screen.txt` file in the `evidence` of `terminal screen` to see what the driver kept.

## Gotchas

- The driver numbers the sessions of a run, stopped ones too: `tui-1`, then `tui-2`. When more than
  one runs, name one with `--session`. When none runs, a command without `--session` reads the
  session started last.
- A program that the driver stops exits with code 143. A program that quits on `q` exits with
  code 0.
- A redraw can land a moment after `terminal press` returns. Wait for the text you expect with
  `terminal wait` before you read the screen.
