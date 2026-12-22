import { expect, onTestFinished, test } from 'bun:test';
import { rm } from 'node:fs/promises';
import { ssh } from '@wringer/core';
import { createTestSSHPostgres } from '@wringer/core/test-utils/create-test-ssh-postgres.ts';
import { waitFor } from '@zgeoff/testing';
import { createTempDir } from '@zgeoff/testing/fs';
import { SQL } from 'bun';
import invariant from 'tiny-invariant';
import { buildExecQuery } from './build-exec-query.ts';
import { parseExecResult } from './parse-exec-result.ts';

// One stack frees what each test took, in the reverse of the order it took it: the client, the
// container, then the folder.
async function setupTest() {
  const stack = new AsyncDisposableStack();

  onTestFinished(() => stack.disposeAsync());

  const directory = createTempDir('build-exec-query').path;

  stack.defer(() => rm(directory, { recursive: true, force: true }));

  const setup = new AbortController();

  stack.defer(() => {
    setup.abort();
  });

  const postgres = await createTestSSHPostgres(directory, setup.signal);

  stack.defer(() => {
    postgres.remove();
  });

  const admin = new SQL(postgres.url);

  stack.defer(() => admin.close());

  const host = ssh({ destination: postgres.destination, binary: postgres.sshBinary });

  // A transport that starts the client only once the test lets it, as a slow container runtime does.
  const heldHost = ssh({
    destination: postgres.destination,
    binary: postgres.sshBinary,
    prefix: [
      {
        argv: ['sh', '-c', 'while [ ! -e /tmp/start ]; do sleep 0.05; done; exec "$@"', 'sh'],
        shell: false,
      },
    ],
  });

  return {
    createNotes: () => admin`create table notes (id serial primary key, text text not null)`,
    readNotes: async () => {
      const rows: { text: string }[] = await admin`select text from notes order by id`;

      return rows.map((row) => row.text);
    },
    probeIdle: async () => {
      const rows: unknown[] = await admin`
        select pid from pg_stat_activity
        where state = 'active' and pid <> pg_backend_pid() and query like '%pg_sleep%'`;

      return rows.length === 0;
    },
    runWrite: (sql: string, signal: AbortSignal, deadlineAtMs: number) => {
      const query = buildExecQuery({
        dialect: 'postgres',
        program: ['psql'],
        database: 'shop',
        sql,
        params: [],
        write: true,
        deadlineAtMs,
      });

      return host.run({ argv: query.argv, stdin: query.stdin, access: 'read-write', signal });
    },
    runRead: async (sql: string) => {
      const query = buildExecQuery({
        dialect: 'postgres',
        program: ['psql'],
        database: 'shop',
        sql,
        params: [],
        write: false,
        deadlineAtMs: Date.now() + 60_000,
      });

      const result = await host.run({
        argv: query.argv,
        stdin: query.stdin,
        access: 'read-only',
      });

      return parseExecResult({ result, output: query.output, write: false });
    },
    startHeldClient: async () => {
      const opened = await host.run({ argv: ['touch', '/tmp/start'], access: 'read-write' });

      invariant(opened.exitCode === 0, `The gate did not open: ${opened.stderr}`);
    },
    readDatabaseTimeMs: async () => {
      const rows: { nowMs: number }[] =
        await admin`select (extract(epoch from clock_timestamp()) * 1000)::float8 as "nowMs"`;

      return rows[0]?.nowMs ?? 0;
    },
    runHeldWrite: (sql: string, deadlineAtMs: number) => {
      const query = buildExecQuery({
        dialect: 'postgres',
        program: ['psql'],
        database: 'shop',
        sql,
        params: [],
        write: true,
        deadlineAtMs,
      });

      return heldHost.run({ argv: query.argv, stdin: query.stdin, access: 'read-write' });
    },
  };
}

test('it names the columns of a psql read over ssh that returns no rows', async () => {
  const ctx = await setupTest();

  await ctx.createNotes();

  const result = await ctx.runRead('select id, text as label from notes where id < 0');

  expect(result).toStrictEqual({ columns: ['id', 'label'], rows: [], rowCount: 0 });
});

test('it names the columns of a psql read that returns no rows and ends in a comment', async () => {
  const ctx = await setupTest();

  await ctx.createNotes();

  const result = await ctx.runRead('select id, text from notes where 1 = 0; -- done');

  expect(result).toStrictEqual({ columns: ['id', 'text'], rows: [], rowCount: 0 });
});

test('it keeps the SQLSTATE psql prints for a failed read', async () => {
  const ctx = await setupTest();

  await expect(ctx.runRead('select id from orders')).rejects.toMatchObject({
    errno: '42P01',
    message: expect.stringContaining('relation "orders" does not exist'),
  });
});

test('it never commits a psql write over ssh that ran past its deadline', async () => {
  const ctx = await setupTest();

  await ctx.createNotes();

  const [written] = await Promise.allSettled([
    ctx.runWrite(
      "insert into notes (text) select 'late' from pg_sleep(4)",
      AbortSignal.timeout(1500),
      Date.now() + 60_000,
    ),
  ]);

  await waitFor(
    async () => {
      const idle = await ctx.probeIdle();

      invariant(idle, 'Postgres still runs the sleep.');
    },
    { timeoutMs: 8000 },
  );

  const notes = await ctx.readNotes();

  expect({ status: written.status, notes }).toStrictEqual({ status: 'rejected', notes: [] });
});

test('it has postgres stop a psql write at its deadline when no abort reaches psql', async () => {
  const ctx = await setupTest();

  await ctx.createNotes();

  const result = await ctx.runWrite(
    "insert into notes (text) select 'late' from pg_sleep(4)",
    new AbortController().signal,
    Date.now() + 1500,
  );

  const notes = await ctx.readNotes();

  // psql exits 3 when `ON_ERROR_STOP` ends the script at a failed statement.
  expect({ exitCode: result.exitCode, stderr: result.stderr, notes }).toStrictEqual({
    exitCode: 3,
    stderr: expect.stringContaining('canceling statement due to statement timeout'),
    notes: [],
  });
});

test('it has postgres stop a psql write at a deadline its transport startup used up in part', async () => {
  const ctx = await setupTest();

  await ctx.createNotes();

  const deadlineAtMs = Date.now() + 4000;

  const writing = ctx.runHeldWrite(
    "insert into notes (text) select 'late' from pg_sleep(3)",
    deadlineAtMs,
  );

  // Less is left than the statement sleeps, though the whole 4 s would have covered it.
  await waitFor(
    async () => {
      const nowMs = await ctx.readDatabaseTimeMs();

      invariant(nowMs >= deadlineAtMs - 2000, 'The deadline is still more than 2 s away.');
    },
    { timeoutMs: 5000 },
  );

  await ctx.startHeldClient();

  const result = await writing;
  const notes = await ctx.readNotes();

  expect({ exitCode: result.exitCode, stderr: result.stderr, notes }).toStrictEqual({
    exitCode: 3,
    stderr: expect.stringContaining('canceling statement due to statement timeout'),
    notes: [],
  });
});

test('it has postgres refuse a psql write whose deadline passed while its transport started', async () => {
  const ctx = await setupTest();

  await ctx.createNotes();

  const result = await ctx.runWrite(
    "insert into notes (text) values ('late')",
    new AbortController().signal,
    Date.now() - 1,
  );

  const notes = await ctx.readNotes();

  expect({ exitCode: result.exitCode, stderr: result.stderr, notes }).toStrictEqual({
    exitCode: 3,
    stderr: expect.stringContaining("The command's deadline passed before the statement started."),
    notes: [],
  });
});
