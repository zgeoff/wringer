import { forEachChild, parse } from 'unbash';
import type { SyntaxNode } from 'unbash';

export interface StatementSpan {
  readonly startLine: number;
  readonly endLine: number;
}

// The lines of the innermost statement of the script that holds the line, or null when none does.
// Bash gives the `ERR` trap the last line of a pipeline that spans lines, so the stop reads the
// whole statement to find the call that failed in it.
export function findStatementSpan(script: string, line: number): StatementSpan | null {
  const starts = collectLineStarts(script);
  const toLine = (pos: number): number => starts.findLastIndex((start) => start <= pos) + 1;
  let found: StatementSpan | null = null;

  const visit = (node: SyntaxNode): void => {
    if (node.type === 'Statement') {
      const span = {
        startLine: toLine(node.pos),
        endLine: toLine(Math.max(node.pos, node.end - 1)),
      };

      if (span.startLine <= line && line <= span.endLine) {
        found = span;
      }
    }

    forEachChild(node, visit);
  };

  visit(parse(script));

  return found;
}

function collectLineStarts(text: string): number[] {
  const starts = [0];

  // unbash gives string indices, so scan by index, never by code point.
  for (let index = text.indexOf('\n'); index !== -1; index = text.indexOf('\n', index + 1)) {
    starts.push(index + 1);
  }

  return starts;
}
