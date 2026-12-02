# db-driver

The db driver runs SQL on the shop's database and returns the rows.

## Journey

1. Count the orders, place one, and check that the count grew by one:

   ```bash
   bun verify use --feature db-driver
   BEFORE=$(bun verify db query 'select count(*) as orders from orders' --get 'rows[0].orders')
   bun verify action place-order
   bun verify db query 'select count(*) as orders from orders' \
     --expect-data "{\"rows\":[{\"orders\":$((BEFORE + 1))}]}"
   ```

## End state

- The `orders` value in the first row of the second query is one more than in the first query.
