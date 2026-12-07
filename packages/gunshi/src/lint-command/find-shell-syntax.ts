const operators: Readonly<Record<string, string>> = {
  '|': 'a pipe',
  '&': 'the operator `&`',
  ';': 'the operator `;`',
  '<': 'a redirect',
  '>': 'a redirect',
  '(': 'a subshell',
  ')': 'a subshell',
  '`': 'a command substitution',
};

const expansions: Readonly<Record<string, string>> = {
  '((': 'an arithmetic expansion',
  '[': 'an arithmetic expansion',
  '(': 'a command substitution',
};

// The shell expands `~` after the `=` of a word that starts with a variable's name, and after a
// `:` in that word's value.
const assignmentPattern = /^[A-Za-z_]\w*=(?:.*:)?$/u;

// The shell expands braces that hold a comma or a `..` range, and leaves `{}` and `{a}` as text.
const braceListPattern = /^\{\S*(?:,|\.\.)\S*\}/u;

// What a command line holds that only a shell reads, as words for a failure, or null for a line
// that is one command. Single quotes keep their text as it is, double quotes still expand `$` and
// a backtick, and a `$` before any other character, such as a space or a closing quote, is text.
export function findShellSyntax(line: string): string | null {
  let quote: "'" | '"' | null = null;
  let isWordStart = true;
  let wordStart = 0;

  for (let index = 0; index < line.length; index += 1) {
    const character = line.charAt(index);
    const wasWordStart = isWordStart;

    isWordStart = quote === null && /\s/u.test(character);
    wordStart = isWordStart ? index + 1 : wordStart;

    if (quote === "'") {
      quote = character === "'" ? null : quote;
    } else if (character === '$' && isExpansionStart(line.charAt(index + 1), quote)) {
      return (
        expansions[line.slice(index + 1, index + 3)] ??
        expansions[line.charAt(index + 1)] ??
        'a variable'
      );
    } else if (character === '`') {
      return 'a command substitution';
    } else if (character === '\\') {
      if (index === line.length - 1) {
        return 'a backslash that joins it to the next line';
      }

      index += 1;
    } else if (quote === '"') {
      quote = character === '"' ? null : quote;
    } else if (character === "'" || character === '"') {
      quote = character;
    } else if (character === '#' && wasWordStart) {
      return 'a comment after the command';
    } else if (operators[character] !== undefined) {
      return operators[character];
    } else if (character === '*' || character === '?' || character === '[') {
      return `\`${character}\` outside quotes, which the shell matches against file names`;
    } else if (character === '~' && wasWordStart) {
      return '`~` at the start of a word, which the shell expands to the home folder';
    } else if (character === '~' && assignmentPattern.test(line.slice(wordStart, index))) {
      return '`~` after `=` in a word that starts with a name, which the shell expands to the home folder';
    } else if (character === '{' && braceListPattern.test(line.slice(index))) {
      return '`{` outside quotes, which the shell expands to one word for each item between the braces';
    }
  }

  return quote === null ? null : 'an unclosed quote';
}

// The shell expands `$` only before one of these, and before a quote outside double quotes.
const expansionStartPattern = /[\w{([@*#?!$-]/u;

function isExpansionStart(next: string, quote: '"' | null): boolean {
  return expansionStartPattern.test(next) || (quote === null && (next === "'" || next === '"'));
}
