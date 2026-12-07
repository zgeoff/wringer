import type { ReportDocument } from '../report-document/report-document.ts';
import { collectShownEntries } from '../report-plan/collect-shown-files.ts';
import { isSizedAsLink } from '../report-plan/is-sized-as-link.ts';
import type { ReportPlan } from '../report-plan/report-plan.ts';
import type { UploadItem } from './upload-evidence.ts';

// The items `publish` uploads: each file the plan shows as a link, labelled by its feature. Every
// section in the list uploads, so each item's target uploads.
export function collectUploadItems(
  document: ReportDocument,
  plan: ReportPlan,
  linkChars: number,
): readonly UploadItem[] {
  return collectShownEntries(document, plan).flatMap((entry) => {
    const section = document.sections.get(entry.feature);

    if (
      section === undefined ||
      !isSizedAsLink(section, entry.file, { linkChars, linkHosts: document.linkHosts })
    ) {
      return [];
    }

    return [
      {
        evidence: entry.file.evidence,
        targetUploads: true,
        label: `${document.registry}/${entry.feature}`,
      },
    ];
  });
}
