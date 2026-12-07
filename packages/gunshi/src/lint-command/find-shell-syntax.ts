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

// What a command line holds that only a shell reads, as words for a failure, or null for a line
// that is one command. Single quotes keep their text as it is, double quotes still expand `$` and
// a backtick, and a `$` before any other character, such as a space or a closing quote, is text.
export function findShellSyntax(line: string): string | null {
  let quote: "'" | '"' | null = null;
  let isWordStart = true;

  for (let index = 0; index < line.length; index += 1) {
    const character = line.charAt(index);
    const wasWordStart = isWordStart;

    isWordStart = quote === null && /\s/u.test(character);

    if (quote === "'") {
      quote = character === "'" ? null : quote;
    } else if (character === '$' && isExpansionStart(line.charAt(index + 1), quote)) {
      return line.charAt(index + 1) === '(' ? 'a command substitution' : 'a variable';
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
    }
  }

  return quote === null ? null : 'an unclosed quote';
}

// The shell expands `$` only before one of these, and before a quote outside double quotes.
const expansionStartPattern = /[\w{(@*#?!$-]/u;

function isExpansionStart(next: string, quote: '"' | null): boolean {
  return expansionStartPattern.test(next) || (quote === null && (next === "'" || next === '"'));
}
