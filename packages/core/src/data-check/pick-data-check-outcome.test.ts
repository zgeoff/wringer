import { expect, test } from 'bun:test';
import { createSecretSet } from '../secrets/create-secret-set.ts';
import { pickDataCheckOutcome } from './pick-data-check-outcome.ts';

function setupTest() {
  const secrets = createSecretSet();

  secrets.add({ name: 'SHOP_TOKEN', value: 'planted-long-shop-token', origin: 'declared' });

  return {
    secrets,
    plain: { scrubText: (text: string) => text, scrubValue: (value: unknown) => value },
  };
}

test('#pickDataCheckOutcome passes data that matches and gives the value at the path', () => {
  const ctx = setupTest();

  const outcome = pickDataCheckOutcome(
    { rows: [{ count: 1 }] },
    { expectData: { value: { rows: [{ count: 1 }] } }, get: ['rows', 0, 'count'] },
    ctx.plain,
  );

  expect(outcome).toStrictEqual({ failure: null, got: { value: 1 } });
});

test('#pickDataCheckOutcome passes data with no checks and gives no value', () => {
  const ctx = setupTest();

  expect(pickDataCheckOutcome({ rows: [] }, {}, ctx.plain)).toStrictEqual({
    failure: null,
    got: null,
  });
});

test('#pickDataCheckOutcome fails a mismatch with check-failed, the differences and the data', () => {
  const ctx = setupTest();
  const data = { rows: [{ count: 0 }], rowCount: 1 };

  const outcome = pickDataCheckOutcome(
    data,
    { expectData: { value: { rows: [{ count: 1 }] } } },
    ctx.plain,
  );

  expect({
    code: outcome.failure?.code,
    message: outcome.failure?.message,
    data: outcome.failure?.data,
  }).toStrictEqual({
    code: 'check-failed',
    message: 'The data does not match --expect-data: rows[0].count: expected 1, got 0.',
    data: { rows: [{ count: 0 }], rowCount: 1 },
  });
});

test('#pickDataCheckOutcome fails a path that holds no value with check-failed and the data', () => {
  const ctx = setupTest();
  const outcome = pickDataCheckOutcome({ rows: [] }, { get: ['rows', 0, 'id'] }, ctx.plain);

  expect({
    code: outcome.failure?.code,
    message: outcome.failure?.message,
    data: outcome.failure?.data,
  }).toStrictEqual({
    code: 'check-failed',
    message: 'The data holds no value at `rows[0].id`.',
    data: { rows: [] },
  });
});

test('#pickDataCheckOutcome compares a date as the text the envelope prints', () => {
  const ctx = setupTest();
  const data = { date: new Date('2026-01-01T00:00:00Z') };

  const matching = pickDataCheckOutcome(
    data,
    { expectData: { value: { date: '2026-01-01T00:00:00.000Z' } } },
    ctx.plain,
  );

  const objectLike = pickDataCheckOutcome(data, { expectData: { value: { date: {} } } }, ctx.plain);

  expect({ matching: matching.failure, objectLike: objectLike.failure?.code }).toStrictEqual({
    matching: null,
    objectLike: 'check-failed',
  });
});

test('#pickDataCheckOutcome lists the first 20 differences and counts the rest', () => {
  const ctx = setupTest();

  const outcome = pickDataCheckOutcome(
    { counts: Array.from({ length: 5000 }, () => 0) },
    { expectData: { value: { counts: Array.from({ length: 5000 }, () => 1) } } },
    ctx.plain,
  );

  expect({
    listed: outcome.failure?.message.match(/expected 1, got 0/gu)?.length,
    tail: outcome.failure?.message.endsWith('; and 4980 more.'),
  }).toStrictEqual({ listed: 20, tail: true });
});

test('#pickDataCheckOutcome fails a --get path whose key the scrubber renamed', () => {
  const ctx = setupTest();

  const outcome = pickDataCheckOutcome(
    { 'planted-long-shop-token': 'matte' },
    { get: ['planted-long-shop-token'] },
    ctx.secrets,
  );

  expect({ code: outcome.failure?.code, got: outcome.got }).toStrictEqual({
    code: 'check-failed',
    got: null,
  });
});

test('#pickDataCheckOutcome gives the scrubbed value at the --get path', () => {
  const ctx = setupTest();

  const outcome = pickDataCheckOutcome(
    { note: 'paid with planted-long-shop-token' },
    { get: ['note'] },
    ctx.secrets,
  );

  expect(outcome.got).toStrictEqual({ value: 'paid with [redacted:SHOP_TOKEN]' });
});
