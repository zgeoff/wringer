import type { ReportDocument } from '../report-document/report-document.ts';
import { reportMarkers } from '../report-document/report-markers.ts';
import type { ReportPlan } from '../report-plan/report-plan.ts';
import type { SecretSet } from '../secrets/create-secret-set.ts';
import { hasLinkedFile } from './has-linked-file.ts';
import { renderDataNote } from './render-data-note.ts';
import { renderSection } from './render-section.ts';

// The line of a report whose branch has no verdict.
export const noVerdictLine = '<p>No verdict is recorded on this branch.</p>';

// The whole span, from its opening marker to its closing one: one folded block for each verdict.
// Pure: the same document, plan and secrets always give the same text. The secret set scrubs each
// value before it is escaped, and the plan says which cuts the size planner took.
export function renderReport(
  document: ReportDocument,
  plan: ReportPlan,
  secrets: SecretSet,
): string {
  const sections = [...document.sections].map(([feature, section]) =>
    renderSection(section, {
      linkHosts: document.linkHosts,
      secrets,
      cuts: plan.features.get(feature),
    }),
  );

  const parts = [
    reportMarkers.open,
    ...(plan.cuts.droppedData > 0 ? [renderDataNote(hasLinkedFile(document, plan, secrets))] : []),
    ...(sections.length === 0 ? [noVerdictLine] : sections),
  ];

  return `${parts.join('\n\n')}\n${reportMarkers.close}`;
}
