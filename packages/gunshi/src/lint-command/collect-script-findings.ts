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

    if (node.type === 'AndOr') {
      findings.push(
        ...collectAndOrFindings(node, cliWords).map((problem) => ({
          line: toLine(node.pos),
          problem,
        })),
      );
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
  const words = collectRunWords(node);

  if (!cliWords.every((cliWord, index) => words[index]?.value === cliWord)) {
    return null;
  }

  const start = words[0]?.pos ?? node.pos;

  return {
    source: script.slice(start, node.end),
    words: words.slice(cliWords.length).map((word) => toCallWord(word)),
  };
}

// The options of each command that runs the command after it, and of those, the ones that take a
// value as the next word.
const wrapperOptions: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ['builtin', new Set<string>()],
  ['command', new Set<string>()],
  ['exec', new Set(['-a'])],
  ['env', new Set(['-u', '-C', '-S', '--unset', '--chdir', '--split-string'])],
  ['nice', new Set(['-n', '--adjustment'])],
  ['time', new Set(['-f', '-o', '--format', '--output'])],
]);

const assignmentPattern = /^[A-Za-z_][A-Za-z0-9_]*=/u;

// The words of the command a node runs, past `builtin`, `command`, `exec`, `env`, `nice` and
// `time`, and past their options and the assignments `env` takes. `command -v` and `command -V`
// only name a command, so they run none.
function collectRunWords(node: Command): Word[] {
  const words = [node.name, ...node.suffix].filter((part): part is Word => part?.type === 'Word');
  let start = 0;

  for (let options = wrapperOptions.get(words[start]?.value ?? ''); options !== undefined;) {
    const wrapper = words[start]?.value;

    start += 1;

    for (let word = words[start]?.value; word !== undefined; word = words[start]?.value) {
      const isAssignment = wrapper === 'env' && assignmentPattern.test(word);

      if (!isAssignment && (!word.startsWith('-') || word === '-')) {
        break;
      }

      if (word === '--') {
        start += 1;
        break;
      }

      if (wrapper === 'command' && /^-[a-zA-Z]*[vV]/u.test(word)) {
        return [];
      }

      start += options.has(word) ? 2 : 1;
    }

    options = wrapperOptions.get(words[start]?.value ?? '');
  }

  return words.slice(start);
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
const shellCommands = new Set(['bash', 'sh', 'dash', 'zsh']);

const uncheckedHint = 'Write those lines in the journey itself.';

// `set +e` turns the stop off; a declaration that assigns `$(…)` takes the declaration's own exit
// status, which is 0 even when the command inside failed; and a shell that runs a string or its
// stdin, or `eval`, runs lines lint never sees.
function collectCommandFindings(node: Command): string[] {
  const words = collectRunWords(node).map((word) => word.value);
  const [name, ...rest] = words;

  if (name === 'set') {
    const stopOff = findStopOff(rest);

    return stopOff === null ? [] : [stopOff];
  }

  if (name !== undefined && declarationCommands.has(name) && hasAssignedSubstitution(node)) {
    return [
      `\`${name}\` with \`$(…)\` takes its own exit status, which hides the command's failure. Assign the variable on its own line first.`,
    ];
  }

  if (name === 'eval') {
    return [`\`eval\` runs lines that lint cannot check. ${uncheckedHint}`];
  }

  if (name !== undefined && shellCommands.has(name)) {
    return collectShellFindings(name, rest);
  }

  return [];
}

// What a `set` line turns off, read as bash reads its options: up to the first word that is no
// option, so `set -- +e` only sets a positional argument.
function findStopOff(words: readonly string[]): string | null {
  for (let index = 0; index < words.length; index += 1) {
    const word = words[index] ?? '';

    if (word === '--' || word === '-' || !/^[-+]/u.test(word)) {
      return null;
    }

    if (/^\+[a-zA-Z]*e/u.test(word)) {
      return '`set +e` turns off the stop at the first failure, so a later failure goes unseen.';
    }

    if (word.endsWith('o')) {
      index += 1;

      const option = words[index];

      if (word.startsWith('+') && option === 'errexit') {
        return '`set +o errexit` turns off the stop at the first failure, so a later failure goes unseen.';
      }

      if (word.startsWith('+') && option === 'pipefail') {
        return '`set +o pipefail` lets a failure inside a pipeline go unseen.';
      }
    }
  }

  return null;
}

// A quoted word such as `"N=$(…)"` assigns as an `N=$(…)` does.
function hasAssignedSubstitution(node: Command): boolean {
  return node.suffix.some(
    (part) =>
      (part.type === 'Assignment' &&
        part.value.type === 'Word' &&
        hasCommandExpansion(part.value)) ||
      (part.type === 'Word' && assignmentPattern.test(part.value) && hasCommandExpansion(part)),
  );
}

function hasCommandExpansion(node: SyntaxNode): boolean {
  let found = node.type === 'CommandExpansion';

  forEachChild(node, (child) => {
    found ||= hasCommandExpansion(child);
  });

  return found;
}

// A shell started with `-c`, or with `-s` or no script file, which reads its lines from stdin.
// `--version` and `--help` only print.
function collectShellFindings(name: string, words: readonly string[]): string[] {
  for (let index = 0; index < words.length; index += 1) {
    const word = words[index] ?? '';

    if (word === '--version' || word === '--help') {
      return [];
    }

    if (/^-[a-zA-Z]*s/u.test(word)) {
      return [
        `\`${name}\` with no script file runs lines from stdin that lint cannot check. ${uncheckedHint}`,
      ];
    }

    if (word === '--' || !/^[-+]/u.test(word)) {
      const hasScript = word !== '--' || index + 1 < words.length;

      return hasScript
        ? []
        : [
            `\`${name}\` with no script file runs lines from stdin that lint cannot check. ${uncheckedHint}`,
          ];
    }

    if (/^-[a-zA-Z]*c/u.test(word)) {
      return [`\`${name} -c\` runs lines that lint cannot check. ${uncheckedHint}`];
    }

    if (word.endsWith('o')) {
      index += 1;
    }
  }

  return [
    `\`${name}\` with no script file runs lines from stdin that lint cannot check. ${uncheckedHint}`,
  ];
}

// Bash runs the left side of `&&` without `set -e`, so any command there but a test that fails
// lets the journey go on; and a `true` or `:` after `||`, whatever its wrappers, arguments or
// redirects, hides the failure of a CLI call before it.
function collectAndOrFindings(node: AndOr, cliWords: readonly string[]): string[] {
  const findings: string[] = [];

  for (const [index, operator] of node.operators.entries()) {
    const left = node.commands[index];
    const right = node.commands[index + 1];
    const name = right?.type === 'Command' ? collectRunWords(right)[0]?.value : undefined;

    if (operator === '&&' && left !== undefined && !isTest(left)) {
      findings.push(
        'A command on the left of `&&` does not stop the journey when it fails. Run it on its own line, or test a value with `[`, `[[` or `test`.',
      );
    }

    if (
      operator === '||' &&
      (name === 'true' || name === ':') &&
      node.commands.slice(0, index + 1).some((command) => hasCall(command, cliWords))
    ) {
      findings.push(
        `\`|| ${name}\` after a CLI call hides its failure, and the journey goes on. Put a check flag on the call, or test its \`--get\` value with bash.`,
      );
    }
  }

  return findings;
}

const testCommands = new Set(['[', 'test']);

function isTest(node: SyntaxNode): boolean {
  if (node.type === 'TestCommand') {
    return true;
  }

  return node.type === 'Command' && testCommands.has(collectRunWords(node)[0]?.value ?? '');
}

function hasCall(node: SyntaxNode, cliWords: readonly string[]): boolean {
  let found = node.type === 'Command' && toCall(node, '', cliWords) !== null;

  forEachChild(node, (child) => {
    found ||= hasCall(child, cliWords);
  });

  return found;
}
