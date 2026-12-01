import { match } from 'ts-pattern';
import { forEachChild, parse } from 'unbash';
import type { AndOr, Command, DoubleQuotedChild, SyntaxNode, Word, WordPart } from 'unbash';

// One word of a CLI call: its text as the command gets it, or the name of the one variable a quoted
// word holds, such as `"$NOTE_ID"`, whose value only the run knows.
export type CallWord =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'variable'; readonly text: string };

interface ScriptCall {
  readonly line: number;

  // The call as the file writes it, from the CLI's first word on.
  readonly source: string;

  // The words after the CLI's own words.
  readonly words: readonly CallWord[];
}

interface ScriptFinding {
  readonly line: number;
  readonly problem: string;
}

export interface ScriptFindings {
  readonly calls: readonly ScriptCall[];

  // Parse errors, and lines that turn off the stop at the first failure.
  readonly findings: readonly ScriptFinding[];
}

// Every CLI call of a journey script, wherever the syntax tree holds it: in `$(…)`, after `||` or
// `&&`, in a pipeline, a heredoc or a continued line. Beside them, each parse error and each line
// that hides a failure from `set -e`.
export function collectScriptFindings(script: string, cliWords: readonly string[]): ScriptFindings {
  const parsed = parse(script);
  const toLine = makeLineFinder(script);
  const calls: ScriptCall[] = [];
  const lines = script.split('\n');

  // A construct left open, such as an `if` with no `fi`, fails at the end of the script, so the
  // error takes the last line with text at or before it.
  const findings: ScriptFinding[] = (parsed.errors ?? []).map((error) => ({
    line: getTextLine(lines, toLine(error.pos)),
    problem: `bash cannot parse the journey: ${error.message}.`,
  }));

  const visit = (node: SyntaxNode): void => {
    if (node.type === 'Command') {
      const call = toCall(node, script, cliWords);

      if (call !== null) {
        calls.push({ ...call, line: toLine(node.pos) });
      }

      findings.push(
        ...collectCommandFindings(node).map((problem) => ({ line: toLine(node.pos), problem })),
      );
    }

    const hider = node.type === 'AndOr' ? findFailureHider(node, cliWords) : null;

    if (hider !== null) {
      findings.push({
        line: toLine(node.pos),
        problem: `\`|| ${hider}\` after a CLI call hides its failure, and the journey goes on. Put a check flag on the call, or test its \`--get\` value with bash.`,
      });
    }

    forEachChild(node, visit);
  };

  visit(parsed);

  return {
    calls: calls.toSorted((left, right) => left.line - right.line),
    findings: findings.toSorted((left, right) => left.line - right.line),
  };
}

function makeLineFinder(text: string): (pos: number) => number {
  const starts = [0];

  // unbash gives string indices, so scan by index, never by code point.
  for (let index = text.indexOf('\n'); index !== -1; index = text.indexOf('\n', index + 1)) {
    starts.push(index + 1);
  }

  return (pos) => starts.findLastIndex((start) => start <= pos) + 1;
}

function getTextLine(lines: readonly string[], line: number): number {
  const index = lines.slice(0, line).findLastIndex((text) => text.trim() !== '');

  return index === -1 ? line : index + 1;
}

function toCall(
  node: Command,
  script: string,
  cliWords: readonly string[],
): Omit<ScriptCall, 'line'> | null {
  const words = [node.name, ...node.suffix].filter((part): part is Word => part?.type === 'Word');

  if (!cliWords.every((cliWord, index) => words[index]?.value === cliWord)) {
    return null;
  }

  const start = words[0]?.pos ?? node.pos;

  return {
    source: script.slice(start, node.end),
    words: words.slice(cliWords.length).map((word) => toCallWord(word)),
  };
}

// A word that is one quoted expansion, such as `"$NOTE_ID"` or `"$((COUNT + 1))"`, is a variable.
// In any other word, each expansion reads as 1, so a value such as `"{\"count\":$((N + 1))}"` is
// checked as the JSON it holds.
function toCallWord(word: Word): CallWord {
  const [part, ...rest] = word.parts ?? [];

  if (part?.type === 'DoubleQuoted' && rest.length === 0 && part.parts.length === 1) {
    const [child] = part.parts;

    if (child !== undefined && isWholeExpansion(child)) {
      return { kind: 'variable', text: word.value };
    }
  }

  return { kind: 'text', text: word.parts === undefined ? word.value : renderParts(word.parts) };
}

function isWholeExpansion(part: DoubleQuotedChild): boolean {
  return (
    part.type === 'SimpleExpansion' ||
    part.type === 'ArithmeticExpansion' ||
    part.type === 'CommandExpansion' ||
    (part.type === 'ParameterExpansion' &&
      part.operation === undefined &&
      part.prefix === undefined &&
      part.index === undefined)
  );
}

const expansionStandIn = '1';

function renderParts(parts: readonly (WordPart | DoubleQuotedChild)[]): string {
  return parts
    .map((part) =>
      match(part)
        .with(
          { type: 'Literal' },
          { type: 'SingleQuoted' },
          { type: 'AnsiCQuoted' },
          (plain) => plain.value,
        )
        .with({ type: 'DoubleQuoted' }, { type: 'LocaleString' }, (quoted) =>
          renderParts(quoted.parts),
        )
        .with(
          { type: 'SimpleExpansion' },
          { type: 'ParameterExpansion' },
          { type: 'CommandExpansion' },
          { type: 'ArithmeticExpansion' },
          { type: 'ProcessSubstitution' },
          () => expansionStandIn,
        )
        .otherwise((other) => other.text),
    )
    .join('');
}

const declarationCommands = new Set(['local', 'export', 'declare', 'readonly', 'typeset']);

// `set +e` turns the stop off, and a declaration that assigns `$(…)` takes the declaration's own
// exit status, which is 0 even when the command inside failed.
function collectCommandFindings(node: Command): string[] {
  const name = node.name?.value;

  if (name === 'set' && node.suffix.some((part) => isStopOff(part))) {
    return ['`set +e` turns off the stop at the first failure, so a later failure goes unseen.'];
  }

  if (name !== undefined && declarationCommands.has(name) && hasAssignedSubstitution(node)) {
    return [
      `\`${name}\` with \`$(…)\` takes its own exit status, which hides the command's failure. Assign the variable on its own line first.`,
    ];
  }

  return [];
}

function isStopOff(part: Command['suffix'][number]): boolean {
  return part.type === 'Word' && /^\+[a-zA-Z]*e/u.test(part.value);
}

function hasAssignedSubstitution(node: Command): boolean {
  return node.suffix.some(
    (part) =>
      part.type === 'Assignment' && part.value.type === 'Word' && hasCommandExpansion(part.value),
  );
}

function hasCommandExpansion(node: SyntaxNode): boolean {
  let found = node.type === 'CommandExpansion';

  forEachChild(node, (child) => {
    found ||= hasCommandExpansion(child);
  });

  return found;
}

// The `true` or `:` on the right of an or-list whose left side holds a CLI call, or null.
function findFailureHider(node: AndOr, cliWords: readonly string[]): string | null {
  for (const [index, operator] of node.operators.entries()) {
    const right = node.commands[index + 1];
    const name = right?.type === 'Command' && right.suffix.length === 0 ? right.name?.value : null;
    const isNoOp = name === 'true' || name === ':';

    if (
      operator === '||' &&
      isNoOp &&
      node.commands.slice(0, index + 1).some((left) => hasCall(left, cliWords))
    ) {
      return name;
    }
  }

  return null;
}

function hasCall(node: SyntaxNode, cliWords: readonly string[]): boolean {
  let found = node.type === 'Command' && toCall(node, '', cliWords) !== null;

  forEachChild(node, (child) => {
    found ||= hasCall(child, cliWords);
  });

  return found;
}
