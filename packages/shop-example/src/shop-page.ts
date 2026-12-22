/// <reference lib="dom" />
import { createORPCClient } from '@orpc/client';
import type { ContractRouterClient } from '@orpc/contract';
import { OpenAPILink } from '@orpc/openapi-client/fetch';
import { ignoreRejection, toSettledResult } from '@zgeoff/std';
import { shopContract } from './shop-contract.ts';

// The page's script: it places an order through a client built from the contract the app serves,
// so a change to the orders route or its output fails the type check here as well.
const shop: ContractRouterClient<typeof shopContract> = createORPCClient(
  new OpenAPILink(shopContract, { url: globalThis.location.origin }),
);

const heading = document.querySelector('h1');

async function placeOrder(): Promise<void> {
  const placed = await toSettledResult(shop.orders.place());

  const text =
    placed.status === 'fulfilled'
      ? `Order ${placed.value.id} placed`
      : `The order failed: ${placed.reason instanceof Error ? placed.reason.message : String(placed.reason)}`;

  if (heading !== null) {
    heading.textContent = text;
  }
}

document.querySelector('button')?.addEventListener('click', () => {
  ignoreRejection(placeOrder(), 'placeOrder shows a failed order in the heading');
});
