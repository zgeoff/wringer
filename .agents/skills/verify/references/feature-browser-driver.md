# browser-driver

The browser driver, `@wringer/browser`, opens the app's pages in a real browser, prints each page as
an accessibility tree, and acts on the elements an agent names.

## Sub-features

- open-and-read: `browser goto` opens a path of the app, and `browser snapshot` prints the page as a
  tree, with a ref for each element.
- wait: `browser snapshot --until-text` waits until the page shows the text, and fails when the wait
  runs out.
- find-and-act: `click`, `hover`, `type`, `press`, `check` and `uncheck` find one element by
  `--role` and `--name`, by `--label`, by `--text`, or by a `--ref` of the last snapshot.
- evidence: `browser snapshot` and `browser screenshot` each keep a file as evidence.
- tabs: `browser tabs` lists the open tabs, `browser tab` switches or closes one, and
  `browser reset` leaves one blank tab.

## How a user reaches it

- An agent runs `bun verify browser <command>` in a run on a target that gives the driver a config.
  On the shop example, the page at `/` has a heading and one button, "Place order".

## How to drive it

```wringer
bun verify browser goto /
bun verify browser snapshot --until-text 'Place order'
bun verify browser hover --text 'Place order'
bun verify browser click --role button --name 'Place order'
bun verify browser snapshot --until-text placed
bun verify browser screenshot
bun verify browser tabs
```

- After the click, the heading reads "Order <id> placed". Open the screenshot in the command's
  `evidence` to see the page.
- `bun verify browser --help` lists every command, and each command's `--help` lists its locator
  flags.

## Gotchas

- `--until-text` matches case: the heading has "placed", and the button has "Place".
- A locator must match one element. The shop page shows "Place order" once, so `--text` matches the
  button alone.
- The shop page has no field and no checkbox. Name `type`, `check` and `uncheck` in `--not-reached`
  when your change touches them, and run their tests in `packages/browser`.
- The first `bun verify up` on a machine installs the browser, which takes longer.
