# add-item

Check that an item added to the pantry reaches the item list. On the `/pantry` page, a user types a
name and presses Add, and the form sends it to the items API. The journey calls that API, as the
form does, so it checks a change to the API. It never loads the page.

## Journey

1. Count the items:

   ```bash
   bun verify use --feature add-item
   BEFORE=$(bun verify items count --get count)
   ```

2. Add an item, and check that the count grew by one:

   ```bash
   bun verify action add-item --name Oats
   bun verify items count --expect-data "{\"count\":$((BEFORE + 1))}"
   ```

3. List the items, and check that the list holds `Oats`:

   ```bash
   bun verify http request --method GET --path /api/items --get json | grep -F '"name":"Oats"'
   ```

## End state

- The item list holds an item named `Oats`. An earlier journey may have left an `Oats` item, so this
  check alone proves nothing: the count in step 2 proves that the journey added one.
