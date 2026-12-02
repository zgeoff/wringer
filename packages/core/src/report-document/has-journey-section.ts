import type { FeatureReport } from './report-document.ts';

// A stale verdict keeps its journey section, so a reviewer still sees the evidence it was recorded
// with.
export function hasJourneySection(feature: FeatureReport): boolean {
  return feature.status === 'verified' || feature.status === 'stale';
}
