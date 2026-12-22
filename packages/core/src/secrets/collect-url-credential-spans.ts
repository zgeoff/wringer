export interface TextSpan {
  readonly start: number;
  readonly end: number;
}

// Where the user and password of each URL in the text sit, without the `@` after them. A password
// may hold a raw `@`, `/` or `://`, so a span runs to the last `@` that the URL can reach. A user
// with no password counts too, since a token is often sent as one.
export function collectURLCredentialSpans(text: string): TextSpan[] {
  return [...text.matchAll(/\S+/gu)].flatMap((word) =>
    collectWordSpans(word[0]).map((span) => ({
      start: word.index + span.start,
      end: word.index + span.end,
    })),
  );
}

// Some JSON writers escape each `/`. A URL may also leave out its scheme.
const markPattern = /(?<scheme>:?)(?:\/\/|\\\/\\\/)/gu;

// Each search starts where the last one stopped, so the time grows with the length of the word.
function collectWordSpans(word: string): TextSpan[] {
  const spans: TextSpan[] = [];
  let cursor = 0;
  let nextAt = word.indexOf('@');
  let nextQuote = 0;

  for (const mark of word.matchAll(markPattern)) {
    const start = mark.index + mark[0].length;

    if (nextAt !== -1 && nextAt < start) {
      nextAt = word.indexOf('@', start);
    }

    if (nextAt === -1) {
      break;
    }

    if (mark.index < cursor) {
      continue;
    }

    if (nextQuote < start) {
      nextQuote = getQuoteIndex(word, start);
    }

    const end = findCredentialsEnd(word, start, {
      nextAt,
      nextQuote,
      hasScheme: mark.groups?.['scheme'] !== '',
    });

    if (end !== null) {
      spans.push({ start, end });

      cursor = end;
    }
  }

  return spans;
}

const quotePattern = /["'`<>]/gu;

function getQuoteIndex(word: string, from: number): number {
  quotePattern.lastIndex = from;

  return quotePattern.exec(word)?.index ?? word.length;
}

interface Bounds {
  // The first `@` after the mark.
  readonly nextAt: number;

  // The first quote or angle bracket after the mark, or the end of the word. A URL inside JSON or
  // HTML ends there.
  readonly nextQuote: number;
  readonly hasScheme: boolean;
}

const authorityPattern = /[^/]*/uy;

// A user with no password ends at the first character that ends a URL in prose or in a list.
const lonePattern = /^[^:?#"'`\\<>,&(){}[\]]+$/u;

// Digits alone before a delimiter are a port, and a `[` starts an IPv6 host.
const passwordPattern = /^[^:@?#"'`\\<>,&(){}[\]]*:(?!\d*(?:[/?#"'`\\<>,;&(){}[\]]|$))/u;

function findCredentialsEnd(word: string, start: number, bounds: Bounds): number | null {
  authorityPattern.lastIndex = start;

  const authority = authorityPattern.exec(word)?.[0] ?? '';
  const lastInAuthority = authority.lastIndexOf('@');
  const user = authority.slice(0, Math.max(0, lastInAuthority));
  const hasPassword = user.includes(':');

  if (lastInAuthority !== -1 && !hasPassword) {
    const [lone = ''] = user.split('@');

    return bounds.hasScheme && lonePattern.test(lone) ? start + lastInAuthority : null;
  }

  const afterAuthority = word.slice(start + authority.length, start + authority.length + 1);

  const reachesOn =
    bounds.hasScheme && (hasPassword || passwordPattern.test(`${authority}${afterAuthority}`));

  if (reachesOn && bounds.nextAt < bounds.nextQuote) {
    return Math.max(word.lastIndexOf('@', bounds.nextQuote), start + lastInAuthority);
  }

  return hasPassword ? start + lastInAuthority : null;
}
