import { runVerify } from '@wringer/gunshi';
import { createShopRegistry } from '../create-shop-registry.ts';
import { buildTimedWringer } from './build-timed-wringer.ts';

// The shop example's verify CLI with a timer around each driver call. After the command's own
// output, it writes the time the command's driver spent on the app as one line of stderr.
let driverMs = 0;

await runVerify(
  buildTimedWringer(createShopRegistry(), (elapsedMs) => {
    driverMs += elapsedMs;
  }),
  { skill: 'packages/shop-example/verify-shop' },
);

process.stderr.write(`driver-ms ${String(driverMs)}\n`);
