import { readBodyChunks } from './read-body-chunks.ts';

export async function readBodyText(response: Response, signal: AbortSignal): Promise<string> {
  signal.throwIfAborted();

  if (response.body === null) {
    return '';
  }

  const chunks = await readBodyChunks(response.body.pipeThrough(new TextDecoderStream()), signal);

  return chunks.join('');
}
