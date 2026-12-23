import { expect, test } from 'bun:test';
import { buildMockEnvelope } from '../test-utils/build-mock-envelope.ts';
import type { RunEvent } from './run-event.ts';
import { getEventLineBytes, shortenRunEvent } from './shorten-run-event.ts';

test('it returns an event that fits as it is', () => {
  const event: RunEvent = {
    type: 'crashed',
    at: '2026-11-04T10:00:01.000Z',
    reason: 'The kiln went out.',
  };

  expect(shortenRunEvent(event, 1000)).toStrictEqual(event);
});

test('it keeps the start of a long crash reason and says how much it cut', () => {
  const event = shortenRunEvent(
    {
      type: 'crashed',
      at: '2026-11-04T10:00:01.000Z',
      reason: `The kiln went out: ${'x'.repeat(5000)}`,
    },
    4096,
  );

  expect(event).toStrictEqual({
    type: 'crashed',
    at: '2026-11-04T10:00:01.000Z',
    reason: `The kiln went out: ${'x'.repeat(1005)}… [3995 more characters did not fit the run log]`,
  });
});

test.each<{ name: string; event: RunEvent }>([
  {
    name: 'a doctor whose checks together are too long',
    event: {
      type: 'doctor-failed',
      at: '2026-11-04T10:00:01.000Z',
      results: Array.from({ length: 10 }, (_, index) => ({
        name: `shelf-${index}`,
        status: 'failed' as const,
        durationMs: 1,
        code: 'check-failed',
        message: 'x'.repeat(1000),
      })),
    },
  },
  {
    name: 'a doctor with so many failed checks that only a mark of each message fits',
    event: {
      type: 'doctor-failed',
      at: '2026-11-04T10:00:01.000Z',
      results: Array.from({ length: 35 }, (_, index) => ({
        name: `shelf-${index}`,
        status: 'failed' as const,
        durationMs: 1,
        code: 'check-failed',
        message: 'x'.repeat(1000),
      })),
    },
  },
  {
    name: 'a crash with a long hint',
    event: {
      type: 'crashed',
      at: '2026-11-04T10:00:01.000Z',
      reason: 'The kiln went out.',
      hint: 'x'.repeat(5000),
    },
  },
  {
    name: 'a message whose characters grow in JSON',
    event: {
      type: 'late-failure',
      at: '2026-11-04T10:00:01.000Z',
      command: 'recount',
      code: 'internal',
      message: '\u{1}'.repeat(4000),
    },
  },
  {
    name: 'an internal error with a long stack',
    event: {
      type: 'internal-error',
      at: '2026-11-04T10:00:01.000Z',
      command: 'recount',
      stack: 'x'.repeat(5000),
    },
  },
  {
    name: 'an envelope with a long error message and hint',
    event: {
      type: 'envelope',
      at: '2026-11-04T10:00:01.000Z',
      drive: true,
      envelope: buildMockEnvelope({
        ok: false,
        error: { code: 'environment', message: 'x'.repeat(5000), hint: 'x'.repeat(5000) },
      }),
    },
  },
])('it makes $name fit', (row) => {
  expect(getEventLineBytes(shortenRunEvent(row.event, 4096))).toBeLessThanOrEqual(4096);
});

test('it leaves an event over the cap when it holds no free text', () => {
  const event: RunEvent = {
    type: 'launch-ready',
    at: '2026-11-04T10:00:01.000Z',
    endpoints: { web: `http://127.0.0.1:4100/${'x'.repeat(200)}` },
  };

  expect(shortenRunEvent(event, 100)).toStrictEqual(event);
});
