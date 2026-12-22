import { parseSQLTokens } from './parse-sql-tokens.ts';
import type { SQLToken } from './parse-sql-tokens.ts';

type Dialect = 'sqlite' | 'postgres';

export function findStatementBody(dialect: Dialect, sql: string): string | null {
  const whole = parseSQLTokens(dialect, sql);

  if (!whole.closed) {
    return null;
  }

  if (!hasStatementEnd(dialect, whole.tokens)) {
    return sql.trim();
  }

  for (let index = sql.indexOf(';'); index !== -1; index = sql.indexOf(';', index + 1)) {
    const head = parseSQLTokens(dialect, sql.slice(0, index));
    const tail = parseSQLTokens(dialect, sql.slice(index));

    if (head.closed && !hasStatementEnd(dialect, head.tokens) && tail.tokens.every(isSemicolon)) {
      return sql.slice(0, index).trim();
    }
  }

  return null;
}

// A semicolon ends a statement, except inside the body of a SQLite trigger, which holds statements
// of its own and ends at `; end`.
function hasStatementEnd(dialect: Dialect, tokens: readonly SQLToken[]): boolean {
  if (dialect === 'postgres' || !isTrigger(tokens)) {
    return tokens.some((token) => isSemicolon(token));
  }

  return tokens.some(
    (token, index) =>
      isSemicolon(token) && isWord(tokens[index - 1], 'end') && isSemicolon(tokens[index - 2]),
  );
}

function isTrigger(tokens: readonly SQLToken[]): boolean {
  const start = isWord(tokens[0], 'explain') ? 1 : 0;
  const isTemporary = isWord(tokens[start + 1], 'temp') || isWord(tokens[start + 1], 'temporary');

  return (
    isWord(tokens[start], 'create') && isWord(tokens[start + (isTemporary ? 2 : 1)], 'trigger')
  );
}

function isWord(token: SQLToken | undefined, word: string): boolean {
  return token?.kind === 'word' && token.text.toLowerCase() === word;
}

function isSemicolon(token: SQLToken | undefined): boolean {
  return token?.kind === 'symbol' && token.text === ';';
}
