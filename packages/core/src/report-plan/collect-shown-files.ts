import type { ReportDocument, ReportFile } from '../report-document/report-document.ts';
import { isSizedAsLink } from './is-sized-as-link.ts';
import { pickCellFiles } from './pick-cell-files.ts';
import { pickTableRows } from './pick-table-rows.ts';
import type { ReportPlan } from './report-plan.ts';

export interface ShownFile {
  readonly feature: string;
  readonly file: ReportFile;
}

// Every file the plan shows in an Evidence cell, as a link or as a local cell, with the feature
// that shows it.
export function collectShownEntries(
  document: ReportDocument,
  plan: ReportPlan,
): readonly ShownFile[] {
  return [...document.sections].flatMap(([feature, section]) => {
    const cuts = plan.features.get(feature);

    if (cuts?.omitted === true) {
      return [];
    }

    const rows = pickTableRows(section.commands.length, cuts?.collapsed ?? false);

    return rows.indexes.flatMap((index) =>
      pickCellFiles(
        section.commands[index]?.files ?? [],
        cuts?.shortCells.has(index) === true,
      ).kept.map((file): ShownFile => ({ feature, file })),
    );
  });
}

// The files the plan shows as links: the ones `publish` uploads. Every other file stays local.
export function collectShownFiles(
  document: ReportDocument,
  plan: ReportPlan,
  linkChars: number,
): readonly ReportFile[] {
  return collectShownEntries(document, plan)
    .filter((entry) => {
      const section = document.sections.get(entry.feature);

      return (
        section !== undefined &&
        isSizedAsLink(section, entry.file, { linkChars, linkHosts: document.linkHosts })
      );
    })
    .map((entry) => entry.file);
}
