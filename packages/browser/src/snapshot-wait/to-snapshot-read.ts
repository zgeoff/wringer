import type { SnapshotRead } from './read-snapshot.ts';

export interface SnapshotRequest {
  // Wait for a snapshot that holds each of these texts.
  readonly untilText?: string | readonly string[] | undefined;

  // Wait for a snapshot that lacks each of these texts.
  readonly untilNoText?: string | readonly string[] | undefined;

  // Wait for a page whose URL holds this text.
  readonly untilURL?: string | undefined;

  // How long to wait, in place of the action timeout, within the command's deadline.
  readonly timeoutMs?: number | undefined;
}

// The client takes one text or a list, and the wait takes lists.
export function toSnapshotRead(request: SnapshotRequest): SnapshotRead {
  return {
    untilText: toTexts(request.untilText),
    untilNoText: toTexts(request.untilNoText),
    untilURL: request.untilURL,
    timeoutMs: request.timeoutMs,
  };
}

function toTexts(texts: string | readonly string[] | undefined): readonly string[] {
  if (texts === undefined) {
    return [];
  }

  return typeof texts === 'string' ? [texts] : texts;
}
