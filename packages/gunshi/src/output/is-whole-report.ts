import type { OutputMode } from './pick-output-mode.ts';

// An agent reads the report as the text of `report --human`, so only that text is kept whole past
// the cap on an envelope's data.
export function isWholeReport(path: readonly string[], mode: OutputMode): boolean {
  return mode === 'human' && path.join(' ') === 'report';
}
