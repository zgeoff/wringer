# add-item

A cook adds an item to the pantry from the pantry page. The item joins the list on the page, and the
list the items API returns.

## Sub-features

- add-from-page: the Add button adds the typed name to the pantry, and the page lists it.

## How a user reaches it

- Open the pantry page at `/pantry`, type a name, and press the button named "Add".

## How to drive it

```wringer
bun verify action add-item --name Oats
bun verify http request --path /api/items
```

- No command loads the page. `action add-item` sends the request that the Add button sends, so it is
  the closest path to the form. Say in `--not-reached` of `done` that you did not press the button.
- `http request` reads the list the page shows, so you can see the new item in it.

## Gotchas

- An earlier check may have left an item of the same name. Add a name no earlier check used.
