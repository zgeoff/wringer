import type { Redaction } from './redaction/build-redaction.ts';
import { redactURLParams } from './redaction/redact-url-params.ts';

// The path as a message may show it: each redacted parameter replaced, and a path that carries
// a username or password in its URL cut to a fixed text, so the password never reaches a message.
export function showPath(path: string, redaction: Redaction): string {
  const url = URL.parse(path, 'http://wringer.invalid');

  if (url !== null && (url.username !== '' || url.password !== '')) {
    return '[a URL with credentials]';
  }

  return redactURLParams(path, redaction).text;
}
