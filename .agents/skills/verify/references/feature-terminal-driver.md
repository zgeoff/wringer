# terminal-driver

The terminal driver runs the shop's terminal screen, which lists the orders, and reads what it
shows. Pressing `r` redraws the list and counts the refresh.

Before each pass of the journey, run `bun verify up --restart` and `bun verify doctor`. The driver
numbers the sessions of a run, stopped ones included, so without a restart a second pass starts
`tui-2` and fails.

## Journey

1. Place an order, and start the screen. `tui` names a program in the `local` target of the shop's
   wringer registry:

   ```bash
   bun verify use --feature terminal-driver
   ID=$(bun verify action place-order --get id)
   bun verify terminal start tui --expect-data '{"session":"tui-1"}'
   ```

2. Wait for the order's row, the second row of the screen, under the title. The screen puts two
   spaces between the order ID and `mug`:

   ```bash
   bun verify terminal wait --regex "$ID  mug" --expect-data '{"match":{"row":1}}' --get screen.text | sed -n 1p | grep -Fx 'Shop orders'
   ```

3. Press `r`, and read the screen once it counts the refresh:

   ```bash
   bun verify terminal press r
   bun verify terminal wait --text 'Refreshes: 1'
   SCREEN=$(bun verify terminal screen --get text)
   [[ "$SCREEN" == *"$ID  mug"* && "$SCREEN" == *'Refreshes: 1'* ]]
   ```

   Open the `screen.txt` file in the `evidence` of the `terminal screen` command. Expect: it shows
   the order row and `Refreshes: 1`.

4. Stop the screen. 143 is the exit code of a program that the driver ended:

   ```bash
   bun verify terminal stop --expect-data '{"exitCode":143}'
   ```

## End state

- The screen starts with the line `Shop orders`, lists the order that `action place-order` placed,
  and counts one refresh.
- `terminal screen` keeps one `screen.txt` file as evidence.
