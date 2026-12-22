import { parseSQLTokens } from './parse-sql-tokens.ts';
import type { SQLToken } from './parse-sql-tokens.ts';

type Dialect = 'sqlite' | 'postgres';

// The one statement the SQL holds, without the semicolons around it.
export function findStatementBody(dialect: Dialect, sql: string): string | null {
  const lex = parseSQLTokens(dialect, sql);

  if (!lex.closed) {
    return null;
  }

  const first = lex.tokens.findIndex((token) => !isSemicolon(token));

  if (first === -1) {
    return lex.tokens.length === 0 ? sql.trim() : null;
  }

  const statement = lex.tokens.slice(first);
  const end = findStatementEnd(dialect, statement) ?? statement.length;

  if (!statement.slice(end).every((token) => isSemicolon(token))) {
    return null;
  }

  // A comment before the first token or after the last one stays in the body.
  const from = first === 0 ? 0 : lex.starts[first];

  return sql.slice(from, lex.starts[first + end]).trim();
}

function isSemicolon(token: SQLToken | undefined): boolean {
  return token?.kind === 'symbol' && token.text === ';';
}

// A semicolon ends a statement, except inside the body of a SQLite trigger, which holds statements
// of its own and ends at `; end`.
function findStatementEnd(dialect: Dialect, tokens: readonly SQLToken[]): number | null {
  const holdsStatements = dialect === 'sqlite' && isTrigger(tokens);

  const end = tokens.findIndex(
    (token, index) =>
      isSemicolon(token) &&
      (!holdsStatements || (isWord(tokens[index - 1], 'end') && isSemicolon(tokens[index - 2]))),
  );

  return end === -1 ? null : end;
}

const triggerPattern = /^(?:explain (?:query plan )?)?create (?:temp |temporary )?trigger /u;

function isTrigger(tokens: readonly SQLToken[]): boolean {
  const words = tokens
    .slice(0, 6)
    .map((token) => (token.kind === 'word' ? token.text.toLowerCase() : '?'));

  return triggerPattern.test(`${words.join(' ')} `);
}

function isWord(token: SQLToken | undefined, word: string): boolean {
  return token?.kind === 'word' && token.text.toLowerCase() === word;
}
