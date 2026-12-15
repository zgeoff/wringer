import { parseShellWords } from './parse-shell-words.ts';

const placeholderPattern = /(?<=\s)<[A-Za-z][\w-]*>/gu;

// The first `<word>` in a command line that the shell reads as a redirect, or null. A placeholder
// inside quotes is plain text, so it counts only where the text before it closes every quote. One
// after a pipe, a `;` or a `&` belongs to another command, and counts for nothing.
export function findShellPlaceholder(text: string): string | null {
  const end = getCommandEnd(text);

  for (const found of text.matchAll(placeholderPattern)) {
    if (found.index < end && parseShellWords(text.slice(0, found.index)) !== null) {
      return found[0];
    }
  }

  return null;
}

// Where the first command of the line ends: at its first pipe, `;` or `&` outside quotes, or at the
// end of the line.
function getCommandEnd(text: string): number {
  let quote: "'" | '"' | null = null;

  for (let index = 0; index < text.length; index += 1) {
    const character = text.charAt(index);

    if (quote !== null) {
      if (character === '\\' && quote === '"') {
        index += 1;
      } else if (character === quote) {
        quote = null;
      }
    } else if (character === "'" || character === '"') {
      quote = character;
    } else if (character === '\\') {
      index += 1;
    } else if (character === '|' || character === ';' || character === '&') {
      return index;
    }
  }

  return text.length;
}
