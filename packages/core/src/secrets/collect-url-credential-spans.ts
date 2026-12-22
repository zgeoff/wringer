export interface TextSpan {
  readonly start: number;
  readonly end: number;
}

// Where the user and password of each URL sit, percent-encoded or not, without the `@` after them. A
// password may hold a raw `@`, `/`, `://` or space, so a span runs to the last `@` that the URL can
// reach. A user with no password counts too, since a token is often sent as one.
export function collectURLCredentialSpans(text: string): TextSpan[] {
  return mergeSpans(collectSpansAt(text, 0));
}

function mergeSpans(spans: readonly TextSpan[]): TextSpan[] {
  const merged: TextSpan[] = [];

  for (const span of spans.toSorted((first, second) => first.start - second.start)) {
    const last = merged.at(-1);

    if (last !== undefined && span.start < last.end) {
      merged[merged.length - 1] = { start: last.start, end: Math.max(last.end, span.end) };
    } else {
      merged.push(span);
    }
  }

  return merged;
}

// A URL encoded more often than this is left alone, so a hostile text can't repeat the scan.
const maxDecodes = 2;

function collectSpansAt(text: string, decodes: number): TextSpan[] {
  const spans = [...text.matchAll(/[^\r\n]+/gu)].flatMap((line) =>
    collectLineSpans(line[0]).map((span) => ({
      start: line.index + span.start,
      end: line.index + span.end,
    })),
  );

  return decodes === maxDecodes ? spans : [...spans, ...collectEncodedSpans(text, decodes)];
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
  let cursor = 0;
  let nextAt = 0;
  let nextQuote = 0;
  let nextSpace = 0;

  for (const mark of line.matchAll(markPattern)) {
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
}

const authorityPattern = /[^/\s]*/uy;

// An `@` after a `?` or a `#` is part of an email address in a query. The placeholder of another
// scrub stays as it is.
const lonePattern = /^(?!\[redacted\]$)[^:?#"'`\\<>]+$/u;

// Digits alone before a delimiter are a port, and a `[` starts an IPv6 host.
const passwordPattern =
  /^(?!\[)[^:@?#"'`\\<>]*:(?!\d+(?:[/?#"'`\\<>,;&(){}[\]]|[.!:]*(?:\s|$))|["'`\\<>]|$)/u;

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

  // The password holds a space, or the text only reads as one: `https://a.example: ask b@c.example`.
  return bounds.nextAt < bounds.nextQuote
    ? line.lastIndexOf('@', Math.min(bounds.nextQuote, getIndex(line, spacePattern, bounds.nextAt)))
    : null;
}

const encodedPattern = /[\w.~!*'():+,;$%-]+/gu;

function collectEncodedSpans(text: string, decodes: number): TextSpan[] {
  return [...text.matchAll(encodedPattern)].flatMap((run) => {
    if (!/%(?:25)*3a%(?:25)*2f%(?:25)*2f/iu.test(run[0]) || !/%(?:25)*40/u.test(run[0])) {
      return [];
    }

    const parts = [...run[0].matchAll(/%[\da-f]{2}|[^]/giu)];
    const decoded = parts.map((part) => decodePart(part[0])).join('');

    return collectSpansAt(decoded, decodes + 1).map((span) => ({
      start: run.index + (parts[span.start]?.index ?? 0),
      end: run.index + (parts[span.end]?.index ?? run[0].length),
    }));
  });
}

// One character for each part, so an index in the decoded text finds its part. Only ASCII matters to
// the scan. An encoder leaves `'` as it is, so one here is part of the URL and ends nothing.
function decodePart(part: string): string {
  if (part.length === 1) {
    return part === "'" ? 'x' : part;
  }

  const code = Number.parseInt(part.slice(1), 16);

  return code < 0x80 ? String.fromCodePoint(code) : 'x';
}
