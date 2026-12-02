import { match } from 'ts-pattern';
import type { FeatureReport } from './report-document.ts';

// A stale verdict keeps its journey section, so a reviewer still sees the evidence it was recorded
// with.
export function hasJourneySection(feature: FeatureReport): boolean {
  return match(feature.status)
    .with('verified', 'stale', () => true)
    .with('missing', 'unpinned', 'unchanged', () => false)
    .exhaustive();
}
