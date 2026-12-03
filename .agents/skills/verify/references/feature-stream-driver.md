# stream-driver

The stream driver reads the lines that the shop writes to its log.

## Journey

1. Place an order, and keep its ID:

   ```bash
   bun verify use --feature stream-driver
   ID=$(bun verify action place-order --get id)
   ```

2. Read the whole log until it holds the order's line. The line can reach the log after the action
   returns, so the loop reads up to five times, a second apart. Then check that the line shows once:

   ```bash
   RECORDS=''
   for attempt in 1 2 3 4 5; do
     RECORDS=$(bun verify stream read app --from 0 --get records)
     if [[ "$RECORDS" == *"\"order $ID placed\""* ]]; then break; fi
     sleep 1
   done
   [ "$(grep -o "\"order $ID placed\"" <<<"$RECORDS" | wc -l)" -eq 1 ]
   ```

## End state

- The log holds the line `order <id> placed` once, where `<id>` is the `data.id` of
  `action place-order`.
