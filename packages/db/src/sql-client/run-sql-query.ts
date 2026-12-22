import type { Database, SQLQueryBindings } from 'bun:sqlite';
import { randomUUID } from 'node:crypto';
import { WringerError } from '@wringer/core';
import { ignoreRejection } from '@zgeoff/std';
import type { Clock } from '@zgeoff/std';
import type { SQL } from 'bun';
import { match } from 'ts-pattern';
import { z } from 'zod';
import { rowSchema } from '../db-result-schema.ts';
import type { DbResult, Row } from '../db-result-schema.ts';
import { toSafeInteger } from '../to-safe-integer.ts';
import { buildColumnProbe } from './build-column-probe.ts';
import { buildPostgresResult } from './build-postgres-result.ts';
import { initialCancelState, pickCancelStep } from './pick-cancel-step.ts';
import type { CancelEvent } from './pick-cancel-step.ts';
import { pickStatementTimeoutStep } from './pick-statement-timeout-step.ts';
import { runUntilAbort } from './run-until-abort.ts';

// A write opens an existing file read-write, so a mistyped path fails, never makes a new database.
type SqliteMode = 'readonly' | 'readwrite';

// The database clients, and the clock and timer the driver reads its deadlines and retries from.
export interface SQLClients {
  readonly openSqlite: (file: string, mode: SqliteMode) => Database;
  readonly openPostgres: (url: string, sessionName: string) => SQL;
  readonly reportCancelFailure: (message: string) => void;
  readonly clock: Pick<Clock, 'now' | 'sleep'>;

  // The longest a cancel attempt, and then the close of its session, each get, when not the default.
  readonly cancelAttemptBoundMs?: number | undefined;
}

export interface SQLQueryInput {
  readonly adapter: 'sqlite' | 'postgres';
  readonly url: string;
  readonly sql: string;
  readonly params: readonly unknown[];
  readonly write: boolean;
  readonly signal: AbortSignal;
  readonly timeLeftMs: () => number;
}

// A read opens SQLite read-only with `query_only` on, and runs on Postgres in a read-only
// transaction, so the database refuses a statement that writes whatever the caller claimed.
export function runSQLQuery(input: SQLQueryInput, clients: SQLClients): Promise<DbResult> {
  // The cancel below listens for an abort that has yet to come; one that came already never fires.
  if (input.signal.aborted) {
    return Promise.reject(
      new WringerError('timeout', {
        message: 'The query ran past its deadline before it started.',
      }),
    );
  }

  if (input.adapter === 'sqlite') {
    return Promise.try(() => runSqliteQuery(input, clients));
  }

  return runPostgresQuery(input, clients);
}

const rowsSchema = z.array(rowSchema);

// bun:sqlite runs a statement to the end in one call, so the deadline cannot stop it part-way; the
// statement's own column names survive an empty result.
function runSqliteQuery(input: SQLQueryInput, clients: SQLClients): DbResult {
  const params = parseSqliteParams(input.params);
  const mode = input.write ? 'readwrite' : 'readonly';
  const database = clients.openSqlite(input.url, mode);

  try {
    if (!input.write) {
      database.run('pragma query_only = 1');
    }

    const statement = database.query(input.sql);
    const rows = rowsSchema.parse(statement.all(...params)).map((row) => toSafeRow(row));

    return {
      columns: [...statement.columnNames],
      rows,
      rowCount: input.write ? readChanges(database) : rows.length,
    };
  } finally {
    database.close();
  }
}

const sqliteParamsSchema = z.array(
  z.union([z.string(), z.number(), z.bigint(), z.boolean(), z.null(), z.instanceof(Uint8Array)]),
);

function parseSqliteParams(params: readonly unknown[]): SQLQueryBindings[] {
  const parsed = sqliteParamsSchema.safeParse(params);

  if (!parsed.success) {
    throw new WringerError('usage', {
      message: 'A SQLite parameter is a string, a number, a bigint, a boolean, null or bytes.',
    });
  }

  return parsed.data;
}

function toSafeRow(row: Row): Row {
  return Object.fromEntries(
    Object.entries(row).map(([column, value]) => [
      column,
      typeof value === 'bigint' ? toSafeInteger(value) : value,
    ]),
  );
}

const changesSchema = z.strictObject({ count: z.bigint() });

function readChanges(database: Database): number {
  return Number(changesSchema.parse(database.query('select changes() as count').get()).count);
}

// Bun.SQL reads a close timeout in seconds, and 0 means no timeout, so this is the shortest wait
// that still destroys the sockets.
const forceClose = { timeout: 0.05 };

interface QueryProgress {
  settled: boolean;
}

// A Postgres query the deadline cuts off is cancelled in the database, so a write that timed out
// can never commit after the caller has moved on.
async function runPostgresQuery(input: SQLQueryInput, clients: SQLClients): Promise<DbResult> {
  const sessionName = `wringer-${randomUUID()}`;
  const client = clients.openPostgres(input.url, sessionName);
  const progress: QueryProgress = { settled: false };
  let connected = false;

  const cancel = (): void => {
    ignoreRejection(
      runCancelLoop(clients, input.url, sessionName, progress),
      'the loop reports each cancel and close that fails',
    );
  };

  try {
    // A statement queued while the connection opens runs once it is up, before a cancel could see
    // it, so the deadline is checked once the connection is up, and the cancel listens from then.
    await runUntilAbort(
      client.connect(),
      input.signal,
      () =>
        new WringerError('timeout', {
          message: 'The database did not accept the connection before the deadline.',
        }),
    );

    connected = true;

    input.signal.addEventListener('abort', cancel, { once: true });

    // A cancel needs a second connection, which a role's connection limit refuses while this one
    // runs, so the database also stops the statement at the deadline on this connection.
    let step = pickStatementTimeoutStep(null, input.signal.aborted, input.timeLeftMs());

    while (step.kind === 'set') {
      await client.unsafe("select set_config('statement_timeout', $1, false)", [
        String(step.timeoutMs),
      ]);

      step = pickStatementTimeoutStep(step, input.signal.aborted, input.timeLeftMs());
    }

    if (step.kind === 'expired') {
      throw new WringerError('timeout', {
        message: 'The query could not start under a timeout that ends by its deadline.',
      });
    }

    const ran = await runPostgresStatement(client, input);

    return buildPostgresResult(ran.result, input.write, ran.probed);
  } finally {
    progress.settled = true;

    input.signal.removeEventListener('abort', cancel);

    if (connected) {
      await client.close();
    } else {
      // A graceful close waits on the server that stalled the connect and leaves the socket open,
      // so a force close destroys it, and the close runs on without the caller.
      ignoreRejection(
        client.close(forceClose),
        'the caller already has the error that ended the connect',
      );
    }
  }
}

const cancelRetryMs = 100;

interface CancelSession {
  canceller: SQL | null;
}

// Bun.SQL's `cancel()` never reaches a running query, so a second session cancels it by name. The
// loop only carries out the effects each step picks.
async function runCancelLoop(
  clients: SQLClients,
  url: string,
  sessionName: string,
  progress: Readonly<QueryProgress>,
): Promise<void> {
  const session: CancelSession = { canceller: null };
  let state = initialCancelState;
  let event: CancelEvent = { kind: 'tick', settled: progress.settled };

  for (;;) {
    const step = pickCancelStep(state, event);

    state = step.state;

    for (const effect of step.effects) {
      const next = await match(effect)
        .with({ kind: 'stop' }, () => Promise.resolve('stop' as const))
        .with({ kind: 'report' }, (report) => {
          clients.reportCancelFailure(report.message);

          return Promise.resolve(null);
        })
        .with({ kind: 'close' }, async () => {
          await closeSession(clients, session.canceller);

          session.canceller = null;

          return null;
        })
        .with({ kind: 'wait' }, async (): Promise<CancelEvent> => {
          await clients.clock.sleep(cancelRetryMs);

          return { kind: 'tick', settled: progress.settled };
        })
        .with({ kind: 'attempt' }, () => runCancelAttempt(clients, session, { url, sessionName }))
        .exhaustive();

      if (next === 'stop') {
        return;
      }

      event = next ?? event;
    }
  }
}

// A cancel session against a server that accepts and never answers would hold the loop for good.
const defaultCancelAttemptBoundMs = 2000;

// Nothing awaits the loop, so a failed close is reported, never thrown.
async function closeSession(clients: SQLClients, session: SQL | null): Promise<void> {
  if (session === null) {
    return;
  }

  try {
    await runUntilAbort(
      session.close(),
      AbortSignal.timeout(clients.cancelAttemptBoundMs ?? defaultCancelAttemptBoundMs),
      () => new Error('the close timed out'),
    );
  } catch (error) {
    // The graceful close that timed out leaves the socket open, so this one destroys it.
    ignoreRejection(
      session.close(forceClose),
      'the query is over, and a socket left open ends with the process',
    );

    clients.reportCancelFailure(`The cancel session could not be closed: ${String(error)}`);
  }
}

interface CancelTarget {
  readonly url: string;
  readonly sessionName: string;
}

const cancelSQL = 'select pg_cancel_backend(pid) from pg_stat_activity where application_name = $1';

async function runCancelAttempt(
  clients: SQLClients,
  session: CancelSession,
  target: CancelTarget,
): Promise<CancelEvent> {
  const boundMs = clients.cancelAttemptBoundMs ?? defaultCancelAttemptBoundMs;

  try {
    session.canceller ??= clients.openPostgres(target.url, `${target.sessionName}-cancel`);

    await runUntilAbort(
      session.canceller.unsafe(cancelSQL, [target.sessionName]),
      AbortSignal.timeout(boundMs),
      () => new Error(`The cancel attempt timed out after ${boundMs} ms.`),
    );

    return { kind: 'cancelled' };
  } catch (error) {
    return { kind: 'failed', message: String(error) };
  }
}

interface PostgresRun {
  readonly result: unknown;

  // The column probe's result, or null when the read needed none.
  readonly probed: unknown;
}

async function runPostgresStatement(client: SQL, input: SQLQueryInput): Promise<PostgresRun> {
  if (input.write) {
    const result: unknown = await startPostgresQuery(client, input.sql, input.params);

    return { result, probed: null };
  }

  return client.begin('read only', async (transaction) => {
    const result: unknown = await startPostgresQuery(transaction, input.sql, input.params);

    const rows: readonly unknown[] = Array.isArray(result) ? result : [];
    const probe = buildColumnProbe(input.sql, rows);

    const probed: unknown =
      probe === null ? null : await startPostgresQuery(transaction, probe, input.params);

    return { result, probed };
  });
}

// Bun.SQL sends `unsafe` with no parameters as a simple query, which runs every statement in the
// text, so `COMMIT; DELETE …` would end the read-only transaction. A tagged query always takes the
// extended protocol, where Postgres refuses a second statement.
function startPostgresQuery(
  sql: SQL,
  text: string,
  params: readonly unknown[],
): SQL.Query<unknown> {
  return params.length === 0
    ? sql<unknown>(buildTemplateObject(text))
    : sql.unsafe<unknown>(text, [...params]);
}

// Bun 1.4.5 and 1.5.0 refuse a template object whose `raw` property is enumerable, as an assigned one is.
function buildTemplateObject(text: string): TemplateStringsArray {
  const strings = Object.assign([text], { raw: [text] });

  return Object.defineProperty(strings, 'raw', { enumerable: false });
}
