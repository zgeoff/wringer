import { forEachChild, parse } from 'unbash';
import type { SyntaxNode } from 'unbash';

export interface StatementSpan {
  readonly startLine: number;
  readonly endLine: number;

  // The statement as the script writes it.
  readonly text: string;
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
        text: script.slice(node.pos, node.end),
      };

      if (span.startLine <= line && line <= span.endLine) {
        found = span;
      }

      // A pipeline or an `&&` and `||` list is one unit, even when a part is a subshell or a group.
      if (node.command.type === 'Pipeline' || node.command.type === 'AndOr') {
        return;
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
