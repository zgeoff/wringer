import { decodeBody } from './decode-body.ts';
import { parseContentEncoding } from './parse-content-encoding.ts';
import { readBodyChunks } from './read-body-chunks.ts';
import { readBodyText } from './read-body-text.ts';

// Reads the text of a response whose body `fetch` left compressed.
export async function readRawBodyText(
  response: Response,
  method: string,
  signal: AbortSignal,
): Promise<string> {
  const encodings = parseContentEncoding(response.headers.get('content-encoding'));

  if (encodings.length === 0) {
    return readBodyText(response, signal);
  }

  const chunks = response.body === null ? [] : await readBodyChunks(response.body, signal);
  const raw = Buffer.concat(chunks);

  if (raw.length === 0 && isBodiless(response, method)) {
    return '';
  }

  const decoded = await decodeBody(raw, encodings, signal);

  return new TextDecoder().decode(decoded);
}

const BODILESS_STATUSES: ReadonlySet<number> = new Set([204, 205, 304]);

// An empty body is sound only when the response says it has none. Any other is cut before its start.
function isBodiless(response: Response, method: string): boolean {
  return (
    method === 'HEAD' ||
    BODILESS_STATUSES.has(response.status) ||
    /^0+$/u.test(response.headers.get('content-length') ?? '')
  );
}
