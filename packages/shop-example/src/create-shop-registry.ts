import type { Wringer } from '@wringer/core';
import { buildShopBase } from './build-shop-base.ts';
import type { ShopRegistryOptions } from './build-shop-base.ts';

// The example repo's verify registry: the shop base and the shop's features.
export function createShopRegistry(options: ShopRegistryOptions = {}): Wringer {
  return buildShopBase('shop', options)
    .feature(
      {
        name: 'place-order',
        summary: 'Place an order from the shop page',
      },
      {
        name: 'order-failure',
        summary: 'Show on the page that an order failed',
      },
      {
        name: 'list-orders',
        summary: 'List the placed orders through the orders API',
      },
      {
        name: 'order-log',
        summary: 'Log one line for each order placed',
      },
    )
    .build();
}
