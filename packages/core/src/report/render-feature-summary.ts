import type { FeatureReport, Journey } from '../report-document/report-document.ts';
import type { SecretSet } from '../secrets/create-secret-set.ts';
import { staleLabel } from './constants.ts';
import { escapeReportText } from './escape-report-text.ts';
import { formatJourneyStats } from './format-journey-stats.ts';
import { formatTarget } from './format-target.ts';

// The one line of a verified or stale feature: its mark, name, command count, duration and target.
// A stale one also says its verdict holds for an earlier state of its files.
export function renderFeatureSummary(
  feature: FeatureReport,
  journey: Journey,
  secrets: SecretSet,
): string {
  const target = formatTarget(feature, secrets);
  const name = `<code>${escapeReportText(feature.name, secrets)}</code>`;
  const lead = feature.status === 'stale' ? [`⚠️ ${name}`, staleLabel] : [`✅ ${name}`];

  return [
    ...lead,
    escapeReportText(formatJourneyStats(journey), secrets),
    ...(target === null ? [] : [target]),
  ].join(' · ');
}
