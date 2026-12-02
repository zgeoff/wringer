import type { PageSnapshot } from '../browser.ts';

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
  return [
    ...(conditions.untilText ?? [])
      .filter((text) => !snapshot.snapshot.includes(text))
      .map((text) => `never showed the text "${text}"`),
    ...(conditions.untilNoText ?? [])
      .filter((text) => snapshot.snapshot.includes(text))
      .map((text) => `still shows the text "${text}"`),
    ...(conditions.untilURL ?? [])
      .filter((text) => !snapshot.url.includes(text))
      .map((text) => `never reached a URL that holds "${text}"`),
  ];
}
