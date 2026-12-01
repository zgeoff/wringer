import { expect, test } from 'bun:test';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buildMockEnvelope } from '@wringer/core/test-utils/build-mock-envelope.ts';
import { createTempDir } from '@zgeoff/testing/fs';
import { readCallPayloads } from './read-call-payloads.ts';

function setupTest() {
  const folder = createTempDir('payloads');

  return {
    root: folder.path,
    readCallPayloads: (calls: Parameters<typeof readCallPayloads>[0]) =>
      readCallPayloads(calls, (path) => readFile(join(folder.path, path), 'utf8')),
  };
}

test('it fills the data of a judge call and a failed call from their payload files', async () => {
  const ctx = setupTest();

  await writeFile(join(ctx.root, 'judge.json'), '{"text":"The lid is shut.","evidence":[]}');
  await writeFile(join(ctx.root, 'boil.json'), '{"celsius":40}');

  const spilled = { data: null, truncated: true as const };

  const calls = await ctx.readCallPayloads([
    {
      line: 4,
      envelope: buildMockEnvelope({ ...spilled, command: 'judge', truncatedPath: 'judge.json' }),
    },
    {
      line: 5,
      envelope: buildMockEnvelope({
        ...spilled,
        command: 'kettle.boil',
        ok: false,
        error: { code: 'check-failed', message: 'Too cold.', hint: null },
        truncatedPath: 'boil.json',
      }),
    },
  ]);

  expect(calls.map((call) => call.envelope.data)).toStrictEqual([
    { text: 'The lid is shut.', evidence: [] },
    { celsius: 40 },
  ]);
});

test('it keeps null data and the path of a payload file that is gone', async () => {
  const ctx = setupTest();

  const calls = await ctx.readCallPayloads([
    {
      line: 4,
      envelope: buildMockEnvelope({
        command: 'judge',
        data: null,
        truncated: true,
        truncatedPath: 'gone.json',
      }),
    },
  ]);

  expect(calls[0]?.envelope).toMatchObject({ data: null, truncatedPath: 'gone.json' });
});

test('it leaves the payload of a passed call that is no judge unread', async () => {
  const ctx = setupTest();

  await writeFile(join(ctx.root, 'read.json'), '{"celsius":40}');

  const calls = await ctx.readCallPayloads([
    {
      line: 4,
      envelope: buildMockEnvelope({
        command: 'kettle.read',
        data: null,
        truncated: true,
        truncatedPath: 'read.json',
      }),
    },
  ]);

  expect(calls[0]?.envelope.data).toBeNull();
});
