import { expect, test } from 'bun:test';
import { createSecretSet } from './create-secret-set.ts';
import { scrubRunEvent } from './scrub-run-event.ts';

function setupTest() {
  const secrets = createSecretSet();

  secrets.add({ name: 'SHOP_API_TOKEN', value: 'planted-shop-token', origin: 'declared' });

  return { secrets };
}

test('it scrubs the reason and the hint of a crash', () => {
  const ctx = setupTest();

  const event = scrubRunEvent(
    {
      type: 'crashed',
      at: '2026-11-04T10:00:00.000Z',
      reason: 'The till refused planted-shop-token.',
      hint: 'Replace planted-shop-token, then run `up` again.',
    },
    ctx.secrets,
  );

  expect(event).toStrictEqual({
    type: 'crashed',
    at: '2026-11-04T10:00:00.000Z',
    reason: 'The till refused [redacted:SHOP_API_TOKEN].',
    hint: 'Replace [redacted:SHOP_API_TOKEN], then run `up` again.',
  });
});
