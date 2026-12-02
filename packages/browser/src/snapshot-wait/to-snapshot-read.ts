import type { SnapshotRead } from './read-snapshot.ts';

export interface SnapshotRequest {
  // Wait for a snapshot that holds each of these texts.
  readonly untilText?: string | readonly string[] | undefined;

  // Wait for a snapshot that lacks each of these texts.
  readonly untilNoText?: string | readonly string[] | undefined;

  // Wait for a page whose URL holds each of these texts.
  readonly untilURL?: string | readonly string[] | undefined;

  // How long to wait, in place of the action timeout, within the command's deadline.
  readonly waitMs?: number | undefined;
}

// The client takes one text or a list for each condition, and the wait takes lists.
export function toSnapshotRead(request: SnapshotRequest): SnapshotRead {
  return {
    untilText: toTexts(request.untilText),
    untilNoText: toTexts(request.untilNoText),
    untilURL: toTexts(request.untilURL),
    waitMs: request.waitMs,
  };
}

function toTexts(texts: string | readonly string[] | undefined): readonly string[] {
  if (texts === undefined) {
    return [];
  }

  return typeof texts === 'string' ? [texts] : texts;
}
