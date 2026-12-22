// The part of a URL before its host, in a text of any shape. A `/` may be escaped, as some JSON
// writers do.
const authorityMark = /(?<mark>:(?:\/\/|\\\/\\\/))/u;

// Replaces the user and password of each URL in the text, up to the last `@` before the host, and
// keeps that `@`. A user with no password goes too, since a token is often sent as one. The time
// grows with the length of the text alone, whatever the text holds.
export function replaceURLCredentials(text: string, replacement: string): string {
  return text
    .split(authorityMark)
    .map((part, index) => {
      // The marks sit at the odd places, and the text before the first mark holds no authority.
      const length = index === 0 || index % 2 === 1 ? 0 : countCredentialCharacters(part);

      return length === 0 ? part : `${replacement}${part.slice(length)}`;
    })
    .join('');
}

// A user with no password ends at the first character that ends a URL inside JSON, HTML or prose, so
// a URL beside an email address stays whole.
const lonePattern = /^[^\s/:?#"'`\\<>,;&(){}]+@/u;

// A password with a raw `/`. Digits alone before the `/` are a port.
const slashedPattern = /^[^\s/:@?#"'`\\<>,;&(){}[\]]*:(?!\d*(?:[/?#"'`\\<>,;&(){}[\]]|$))/u;

function countCredentialCharacters(part: string): number {
  const token = /^\S*/u.exec(part)?.[0] ?? '';
  const slash = token.indexOf('/');
  const authority = slash === -1 ? token : token.slice(0, slash);
  const last = authority.lastIndexOf('@');

  if (last !== -1 && authority.slice(0, last).includes(':')) {
    return last;
  }

  if (last !== -1) {
    const lone = lonePattern.exec(authority)?.[0];

    return lone === undefined ? 0 : lone.length - 1;
  }

  const first = token.indexOf('@');

  if (first === -1 || !slashedPattern.test(token)) {
    return 0;
  }

  const nextSlash = token.indexOf('/', first);
  const end = nextSlash === -1 ? token.length : nextSlash;

  return token.lastIndexOf('@', end);
}
