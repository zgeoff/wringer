export interface TextSpan {
  readonly start: number;
  readonly end: number;
}

// Where the user and password of each URL in the text sit, without the `@` after them. A password
// may hold a raw `@`, `/`, `://` or space, so a span runs to the last `@` that the URL can reach. A
// user with no password counts too, since a token is often sent as one.
export function collectURLCredentialSpans(text: string): TextSpan[] {
  return [...text.matchAll(/[^\r\n]+/gu)].flatMap((line) =>
    collectLineSpans(line[0]).map((span) => ({
      start: line.index + span.start,
      end: line.index + span.end,
    })),
  );
}

// Some JSON writers escape each `/`. A URL with no scheme follows no character of a path.
const markPattern = /(?::|(?<![\w./\\-]))(?:\/\/|\\\/\\\/)/gu;
const atPattern = /@/gu;

// A URL inside JSON or HTML ends at one of these.
const quotePattern = /["'`<>]/gu;
const spacePattern = /\s/gu;

// Each search starts where the last one stopped, so the time grows with the length of the line.
function collectLineSpans(line: string): TextSpan[] {
  const spans: TextSpan[] = [];
  const marks = [...line.matchAll(markPattern)];
  let cursor = 0;
  let nextAt = 0;
  let nextQuote = 0;
  let nextSpace = 0;

  for (const [index, mark] of marks.entries()) {
    const start = mark.index + mark[0].length;

    if (mark.index < cursor) {
      continue;
    }

    nextAt = nextAt < start ? getIndex(line, atPattern, start) : nextAt;

    if (nextAt === line.length) {
      break;
    }

    nextQuote = nextQuote < start ? getIndex(line, quotePattern, start) : nextQuote;
    nextSpace = nextSpace < start ? getIndex(line, spacePattern, start) : nextSpace;

    const end = findCredentialsEnd(line, start, {
      nextAt,
      nextQuote,
      nextSpace,
      nextMark: marks[index + 1]?.index ?? line.length,
    });

    if (end !== null) {
      spans.push({ start, end });

      cursor = end;
    }
  }

  return spans;
}

// The first match at or after an index, or the end of the line.
function getIndex(line: string, pattern: RegExp, from: number): number {
  pattern.lastIndex = from;

  return pattern.exec(line)?.index ?? line.length;
}

// Where the first of each comes after the mark, or the end of the line.
interface Bounds {
  readonly nextAt: number;
  readonly nextQuote: number;
  readonly nextSpace: number;
  readonly nextMark: number;
}

const authorityPattern = /[^/\s]*/uy;

// An `@` after a `?` or a `#` is part of an email address in a query. The placeholder of another
// scrub stays as it is.
const lonePattern = /^(?!\[redacted\]$)[^:?#"'`\\<>]+$/u;

// Digits alone before a delimiter are a port, and a `[` starts an IPv6 host.
const passwordPattern =
  /^(?!\[)[^:@?#"'`\\<>]*:(?!\d+(?:[/?#"'`\\<>,;&(){}[\]]|[.!:]*(?:\s|$))|[\s"'`\\<>]|$)/u;

function findCredentialsEnd(line: string, start: number, bounds: Bounds): number | null {
  authorityPattern.lastIndex = start;

  const authority = authorityPattern.exec(line)?.[0] ?? '';
  const lastInAuthority = authority.lastIndexOf('@');
  const user = authority.slice(0, Math.max(0, lastInAuthority));
  const hasPassword = user.includes(':');

  if (lastInAuthority !== -1 && !hasPassword) {
    const [lone = ''] = user.split('@');

    return lonePattern.test(lone) ? start + lastInAuthority : null;
  }

  const afterAuthority = line.slice(start + authority.length, start + authority.length + 1);

  if (!hasPassword && !passwordPattern.test(`${authority}${afterAuthority}`)) {
    return null;
  }

  if (bounds.nextAt < Math.min(bounds.nextQuote, bounds.nextSpace)) {
    const last = line.lastIndexOf('@', Math.min(bounds.nextQuote, bounds.nextSpace));

    return Math.max(last, start + lastInAuthority);
  }

  if (hasPassword) {
    return start + lastInAuthority;
  }

  // The password holds a space. A URL that starts before the `@` owns it instead.
  return bounds.nextAt < Math.min(bounds.nextQuote, bounds.nextMark)
    ? line.lastIndexOf('@', Math.min(bounds.nextQuote, getIndex(line, spacePattern, bounds.nextAt)))
    : null;
}
