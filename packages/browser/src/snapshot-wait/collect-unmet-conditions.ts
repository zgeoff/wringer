import type { PageSnapshot } from '../browser.ts';
import { parseSnapshotLine } from '../snapshot-elements/parse-snapshot-line.ts';

export interface SnapshotConditions {
  // Texts the snapshot must each hold.
  readonly untilText?: readonly string[] | undefined;

  // Texts the snapshot must each lack.
  readonly untilNoText?: readonly string[] | undefined;

  // Texts the page's URL must each hold.
  readonly untilURL?: readonly string[] | undefined;
}

// A case-sensitive substring match, so an empty list means the snapshot is the one to return.
export function collectUnmetConditions(
  snapshot: Pick<PageSnapshot, 'url' | 'snapshot'>,
  conditions: SnapshotConditions,
): string[] {
  const shown = collectShownTexts(snapshot.snapshot);
  const isShown = (text: string): boolean => shown.some((candidate) => candidate.includes(text));

  return [
    ...(conditions.untilText ?? [])
      .filter((text) => !isShown(text))
      .map((text) => `never showed the text "${text}"`),
    ...(conditions.untilNoText ?? [])
      .filter((text) => isShown(text))
      .map((text) => `still shows the text "${text}"`),
    ...(conditions.untilURL ?? [])
      .filter((text) => !snapshot.url.includes(text))
      .map((text) => `never reached a URL that holds "${text}"`),
  ];
}

// The snapshot as printed, so a text such as `button "Save" [disabled]` matches, and each name and
// text as the page shows it, because the print escapes the quotes and backslashes in them.
function collectShownTexts(snapshot: string): string[] {
  return [
    snapshot,
    ...snapshot.split('\n').flatMap((line) => {
      const item = parseSnapshotLine(line);

      return [item.name, item.value];
    }),
  ];
}
