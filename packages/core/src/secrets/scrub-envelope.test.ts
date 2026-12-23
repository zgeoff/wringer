import { expect, test } from 'bun:test';
import type { Envelope } from '../envelope/envelope.ts';
import { WringerError } from '../wringer-error.ts';
import { createSecretSet } from './create-secret-set.ts';
import { scrubEnvelope, scrubFailure } from './scrub-envelope.ts';

function setupTest() {
  const secrets = createSecretSet();

  secrets.add({ name: 'SHOP_API_TOKEN', value: 'planted-shop-token', origin: 'declared' });

  const envelope: Envelope = {
    wringer: 2,
    ok: true,
    command: 'action',
    target: 'local',
    instance: 'run-1',
    feature: 'checkout',
    sha: 'abc1234',
    durationMs: 5,
    data: null,
    evidence: [],
    cursors: {},
    error: null,
    warnings: [],
  };

  return { secrets, envelope };
}

test('#scrubEnvelope scrubs the kind and the folder of an evidence item and keeps its file name', () => {
  const ctx = setupTest();

  const scrubbed = scrubEnvelope(
    {
      ...ctx.envelope,
      evidence: [
        {
          kind: 'planted-shop-token',
          path: '.planted-shop-token/planted-shop-token.txt',
          sha256: 'a'.repeat(64),
          scrub: 'text',
        },
      ],
    },
    ctx.secrets,
  );

  expect(scrubbed.evidence).toStrictEqual([
    {
      kind: '[redacted:SHOP_API_TOKEN]',
      path: '.[redacted:SHOP_API_TOKEN]/planted-shop-token.txt',
      sha256: 'a'.repeat(64),
      scrub: 'text',
    },
  ]);
});

test('#scrubEnvelope scrubs a cursor key and keeps its value', () => {
  const ctx = setupTest();

  const scrubbed = scrubEnvelope(
    { ...ctx.envelope, cursors: { 'planted-shop-token': 3 } },
    ctx.secrets,
  );

  expect(scrubbed.cursors).toStrictEqual({ '[redacted:SHOP_API_TOKEN]': 3 });
});

test('#scrubEnvelope scrubs the folder of a path with backslashes', () => {
  const ctx = setupTest();

  const scrubbed = scrubEnvelope(
    { ...ctx.envelope, truncatedPath: String.raw`planted-shop-token\payload.json` },
    ctx.secrets,
  );

  expect(scrubbed.truncatedPath).toBe(String.raw`[redacted:SHOP_API_TOKEN]\payload.json`);
});

test('#scrubEnvelope scrubs the command, target, instance, feature and sha', () => {
  const ctx = setupTest();

  const scrubbed = scrubEnvelope(
    {
      ...ctx.envelope,
      command: 'planted-shop-token',
      target: 'planted-shop-token',
      instance: 'planted-shop-token',
      feature: 'planted-shop-token',
      sha: 'planted-shop-token',
    },
    ctx.secrets,
  );

  expect([
    scrubbed.command,
    scrubbed.target,
    scrubbed.instance,
    scrubbed.feature,
    scrubbed.sha,
  ]).toStrictEqual(Array.from({ length: 5 }, () => '[redacted:SHOP_API_TOKEN]'));
});

test('#scrubEnvelope scrubs the data, the folder of the truncated path and the error text', () => {
  const ctx = setupTest();

  const scrubbed = scrubEnvelope(
    {
      ...ctx.envelope,
      ok: false,
      data: { 'planted-shop-token': ['planted-shop-token'] },
      truncated: true,
      truncatedPath: 'planted-shop-token/payload.json',
      error: { code: 'internal', message: 'planted-shop-token', hint: 'planted-shop-token' },
    },
    ctx.secrets,
  );

  expect({
    data: scrubbed.data,
    truncatedPath: scrubbed.truncatedPath,
    error: scrubbed.error,
  }).toStrictEqual({
    data: { '[redacted:SHOP_API_TOKEN]': ['[redacted:SHOP_API_TOKEN]'] },
    truncatedPath: '[redacted:SHOP_API_TOKEN]/payload.json',
    error: {
      code: 'internal',
      message: '[redacted:SHOP_API_TOKEN]',
      hint: '[redacted:SHOP_API_TOKEN]',
    },
  });
});

test('#scrubEnvelope scrubs the flag, positional, path keys and message of each issue', () => {
  const ctx = setupTest();

  const scrubbed = scrubEnvelope(
    {
      ...ctx.envelope,
      ok: false,
      error: {
        code: 'usage',
        message: 'The command line has 2 problems.',
        hint: null,
        issues: [
          {
            flag: '--planted-shop-token',
            path: ['planted-shop-token', 0],
            message: 'Give it a number, not `planted-shop-token`.',
          },
          { positional: 'planted-shop-token', message: 'Give this positional argument.' },
        ],
      },
    },
    ctx.secrets,
  );

  expect(scrubbed.error?.issues).toStrictEqual([
    {
      flag: '--[redacted:SHOP_API_TOKEN]',
      path: ['[redacted:SHOP_API_TOKEN]', 0],
      message: 'Give it a number, not `[redacted:SHOP_API_TOKEN]`.',
    },
    { positional: '[redacted:SHOP_API_TOKEN]', message: 'Give this positional argument.' },
  ]);
});

test('#scrubFailure scrubs the issues of a usage error', () => {
  const ctx = setupTest();

  const scrubbed = scrubFailure(
    new WringerError('usage', {
      message: '--header: Give it a number, not `planted-shop-token`.',
      issues: [{ flag: '--header', message: 'Give it a number, not `planted-shop-token`.' }],
    }),
    ctx.secrets,
  );

  expect({ message: scrubbed?.message, issues: scrubbed?.issues }).toStrictEqual({
    message: '--header: Give it a number, not `[redacted:SHOP_API_TOKEN]`.',
    issues: [{ flag: '--header', message: 'Give it a number, not `[redacted:SHOP_API_TOKEN]`.' }],
  });
});
