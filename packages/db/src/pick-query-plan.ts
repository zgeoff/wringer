import { WringerError } from '@wringer/core';
import type { Effect } from '@wringer/core';
import { buildExecQuery } from './exec-client/build-exec-query.ts';
import type { ExecQuery } from './exec-client/build-exec-query.ts';
import { pickQueryEffect } from './pick-query-effect.ts';
import type { DbConfig } from './pick-query-effect.ts';
import { findStatementBody } from './sql-parsing/find-statement-body.ts';
import { isUndeclaredWrite } from './sql-parsing/is-undeclared-write.ts';

export interface PlannedQuery {
  readonly sql: string;
  readonly params: readonly unknown[];
  readonly write: boolean;
}

export type QueryPlan =
  | { readonly kind: 'undeclared-write' }
  | {
      readonly kind: 'sql';
      readonly adapter: 'sqlite' | 'postgres';
      readonly url: string;
      readonly sql: string;
      readonly params: readonly unknown[];
      readonly write: boolean;
    }
  | {
      readonly kind: 'exec';
      readonly exec: ExecQuery;
      readonly effect: Effect;
      readonly write: boolean;
    };

// A read that the database would not refuse in time is an undeclared write before it runs.
export function pickQueryPlan(
  config: DbConfig,
  query: PlannedQuery,
  deadlineAtMs: number,
): QueryPlan {
  const dialect = config.via === 'sql' ? config.adapter : config.dialect;

  if (!query.write && isUndeclaredWrite(dialect, query.sql)) {
    return { kind: 'undeclared-write' };
  }

  if (config.via === 'sql') {
    // bun:sqlite runs the first statement, drops the rest and reports success.
    if (config.adapter === 'sqlite' && findStatementBody('sqlite', query.sql) === null) {
      throw new WringerError('usage', {
        message: 'A SQLite statement runs alone, with no second statement and nothing left open.',
        hint: 'Split the statements into separate queries.',
      });
    }

    return {
      kind: 'sql',
      adapter: config.adapter,
      url: config.url,
      sql: query.sql,
      params: query.params,
      write: query.write,
    };
  }

  return {
    kind: 'exec',
    exec: buildExecQuery({
      dialect: config.dialect,
      program: config.program ?? [config.dialect === 'sqlite' ? 'sqlite3' : 'psql'],
      database: config.database,
      sql: query.sql,
      params: query.params,
      write: query.write,
      deadlineAtMs,
    }),

    // The client call already checked this statement against the target's grants.
    effect: pickQueryEffect(query.sql, query.write, config),
    write: query.write,
  };
}
