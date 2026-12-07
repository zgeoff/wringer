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
        area: 'Ordering',
      },
      {
        name: 'order-failure',
        summary: 'Show on the page that an order failed',
        area: 'Ordering',
      },
      {
        name: 'list-orders',
        summary: 'List the placed orders through the orders API',
        area: 'Orders API',
      },
      {
        name: 'order-log',
        summary: 'Log one line for each order placed',
        area: 'Order log',
      },
      {
        name: 'orders-screen',
        summary: 'List the orders on the terminal screen, and read them again on a key press',
        area: 'Other clients',
      },
      {
        name: 'order-tools',
        summary: 'List and place orders through the tools of the MCP server',
        area: 'Other clients',
      },
    )
    .build();
}
