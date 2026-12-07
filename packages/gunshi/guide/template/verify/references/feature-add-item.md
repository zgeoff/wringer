# add-item

A cook adds an item to the pantry from the pantry page. The item joins the list on the page, and the
list the items API returns.

## Sub-features

- add-from-page: the Add button sends the typed name to the items API, and the page lists the new
  item.
- item-count: each item added adds one to the count of items.

## How a user reaches it

- Open the pantry page at `/pantry`, type a name, and press the button named "Add".

## How to drive it

```wringer
bun verify items count
bun verify action add-item --name Oats
bun verify http request --path /api/items
```

- No command loads the page. `action add-item` sends the request that the Add button sends, so it is
  the closest path to the form. Say in `--not-reached` of `done` that you did not press the button.
- Read the count before and after an item with `items count`: one item in the list doesn't show that
  this check added it.

## Gotchas

- An earlier check may have left an item of the same name. Compare the count before and after, and
  never rely on the name alone.
